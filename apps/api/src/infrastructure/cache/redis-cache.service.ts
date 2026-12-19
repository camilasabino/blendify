import { Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import type { AccountDeletionLedgerPort } from '@/domain/repositories/account-deletion-ledger.port';
import { CoordinationUnavailableError } from '@/domain/errors/coordination-unavailable.error';
import type { UserDataCachePort } from '@/domain/repositories/user-data-cache.port';
import { RedisConnection } from './redis-connection';

export { sanitizeRedisUrl } from './redis-connection';

export const DELETE_IF_VALUE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

export const RENEW_IF_VALUE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('PEXPIRE', KEYS[1], ARGV[2])
end
return 0
`;

function fieldsMatchScript(firstConditionArg: number): string {
  return `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local ok, current = pcall(cjson.decode, raw)
if not ok then return 0 end
for i = ${firstConditionArg}, #ARGV, 2 do
  local node = current
  for part in string.gmatch(ARGV[i], '[^.]+') do
    if type(node) ~= 'table' then
      node = nil
      break
    end
    node = node[part]
  end
  if node ~= ARGV[i + 1] then return 0 end
end
`;
}

export const SET_JSON_IF_FIELDS_SCRIPT = `${fieldsMatchScript(3)}
redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
return 1
`;

export const DELETE_IF_FIELDS_SCRIPT = `${fieldsMatchScript(1)}
redis.call('DEL', KEYS[1])
return 1
`;

export const SET_OWNED_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
if ARGV[3] == 'NX' then
  if not redis.call('SET', KEYS[2], ARGV[1], 'PX', ARGV[2], 'NX') then return 0 end
else
  redis.call('SET', KEYS[2], ARGV[1], 'PX', ARGV[2])
end
redis.call('SADD', KEYS[3], KEYS[2])
redis.call('PEXPIRE', KEYS[3], ARGV[4])
return 1
`;

const MEMORY_SWEEP_INTERVAL_MS = 60 * 1000;
const OWNER_INDEX_KEY_PREFIX = 'melofuse:owner';
const PURGED_OWNER_KEY_PREFIX = 'melofuse:owner-purged';
// Longer than the longest TTL of any entry registered under an owner, and than
// any request that was already running when the owner was purged.
const OWNER_INDEX_TTL_MS = 48 * 60 * 60 * 1000;
const PURGE_CHUNK_SIZE = 500;

export type CoordinationFallback = 'memory' | 'fail-closed';

export interface CacheWriteOptions {
  coordination?: boolean;
  owner?: string;
}

// Keys can embed user ids and raw search terms: logs carry the namespace only.
export function cacheNamespace(key: string): string {
  return key.split(':').slice(0, 2).join(':');
}

/**
 * JSON cache backed by Redis (AOF-persisted via docker-compose).
 * Falls back to process memory if Redis is unreachable so local tests
 * and brief outages do not break the API. Coordination writes (claims and
 * conditional state transitions that guard external side effects) never
 * fall back under the fail-closed policy: mixing Redis and process memory
 * would let two requests both believe they own the same operation.
 */
@Injectable()
export class RedisCacheService implements UserDataCachePort {
  private readonly logger = new Logger(RedisCacheService.name);
  private readonly memory = new Map<
    string,
    { value: string; expiresAt: number }
  >();
  private readonly memoryOwners = new Map<string, Set<string>>();
  private readonly memoryPurgedOwners = new Map<string, number>();
  private sweeper?: NodeJS.Timeout;

  constructor(
    private readonly connection: RedisConnection,
    private readonly coordinationFallback: CoordinationFallback = 'memory',
    private readonly deletions?: Pick<AccountDeletionLedgerPort, 'wasDeleted'>,
  ) {}

  async getJson<T>(
    key: string,
    options: CacheWriteOptions = {},
  ): Promise<T | null> {
    const client = this.clientFor(key, options);
    try {
      if (client) {
        const raw = await client.get(key);
        if (raw == null) {
          return null;
        }
        return JSON.parse(raw) as T;
      }
    } catch (error) {
      this.failIfCoordinated(error, options);
      this.logger.warn(
        `Redis get failed for ${cacheNamespace(key)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    const cached = this.memory.get(key);
    if (!cached) {
      return null;
    }
    if (cached.expiresAt <= Date.now()) {
      this.memory.delete(key);
      return null;
    }
    try {
      return JSON.parse(cached.value) as T;
    } catch {
      this.memory.delete(key);
      return null;
    }
  }

  async setJson(
    key: string,
    value: unknown,
    ttlMs: number,
    options: CacheWriteOptions = {},
  ): Promise<void> {
    const ttlSec = Math.max(1, Math.ceil(ttlMs / 1000));
    const encoded = JSON.stringify(value);
    const client = this.clientFor(key, options);
    let stored = false;

    try {
      if (client) {
        if (options.owner) {
          await this.setOwned(
            client,
            options.owner,
            key,
            encoded,
            ttlSec * 1000,
          );
        } else {
          await client.set(key, encoded, 'EX', ttlSec);
        }
        stored = true;
      }
    } catch (error) {
      this.failIfCoordinated(error, options);
      this.logger.warn(
        `Redis set failed for ${cacheNamespace(key)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    if (!stored) {
      this.remember(key, encoded, ttlMs, options.owner);
    }
    await this.discardIfOwnerDeleted(key, options.owner);
  }

  async setIfAbsent(
    key: string,
    value: string,
    ttlMs: number,
    options: CacheWriteOptions = {},
  ): Promise<boolean> {
    const written = await this.writeIfAbsent(key, value, ttlMs, options);
    if (!written) {
      return false;
    }
    return !(await this.discardIfOwnerDeleted(key, options.owner));
  }

  async exists(key: string, options: CacheWriteOptions = {}): Promise<boolean> {
    const client = this.clientFor(key, options);

    try {
      if (client) {
        return (await client.exists(key)) > 0;
      }
    } catch (error) {
      this.failIfCoordinated(error, options);
      this.logger.warn(
        `Redis exists failed for ${cacheNamespace(key)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    return this.liveMemoryEntry(key) !== null;
  }

  async deleteIfValue(key: string, value: string): Promise<void> {
    if (this.liveMemoryEntry(key)?.value === value) {
      this.memory.delete(key);
    }
    const client = this.connection.readyClient();

    try {
      if (client) {
        await client.eval(DELETE_IF_VALUE_SCRIPT, 1, key, value);
      }
    } catch (error) {
      this.logger.warn(
        `Redis delete-if-value failed for ${cacheNamespace(key)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async renewIfValue(
    key: string,
    value: string,
    ttlMs: number,
    options: CacheWriteOptions = {},
  ): Promise<boolean> {
    const ttl = Math.max(1, Math.ceil(ttlMs));
    const client = this.clientFor(key, options);

    if (client) {
      return (
        (await this.evalScript(
          client,
          options,
          RENEW_IF_VALUE_SCRIPT,
          key,
          value,
          ttl,
        )) === 1
      );
    }

    const entry = this.liveMemoryEntry(key);
    if (entry?.value !== value) {
      return false;
    }
    entry.expiresAt = Date.now() + ttl;
    return true;
  }

  async setJsonIfFields(
    key: string,
    value: unknown,
    ttlMs: number,
    expected: Record<string, string>,
    options: CacheWriteOptions = {},
  ): Promise<boolean> {
    const ttl = Math.max(1, Math.ceil(ttlMs));
    const encoded = JSON.stringify(value);
    const client = this.clientFor(key, options);

    if (client) {
      return (
        (await this.evalScript(
          client,
          options,
          SET_JSON_IF_FIELDS_SCRIPT,
          key,
          encoded,
          ttl,
          ...Object.entries(expected).flat(),
        )) === 1
      );
    }

    const entry = this.liveMemoryEntry(key);
    if (!entry || !memoryFieldsMatch(entry.value, expected)) {
      return false;
    }
    this.remember(key, encoded, ttl);
    return true;
  }

  async deleteIfFields(
    key: string,
    expected: Record<string, string>,
    options: CacheWriteOptions = {},
  ): Promise<boolean> {
    const client = this.clientFor(key, options);

    if (client) {
      return (
        (await this.evalScript(
          client,
          options,
          DELETE_IF_FIELDS_SCRIPT,
          key,
          ...Object.entries(expected).flat(),
        )) === 1
      );
    }

    const entry = this.liveMemoryEntry(key);
    if (!entry || !memoryFieldsMatch(entry.value, expected)) {
      return false;
    }
    this.memory.delete(key);
    return true;
  }

  // A request that was already running must not bring purged entries back, so
  // the owner is marked before its keys are read.
  async purgeOwner(owner: string): Promise<void> {
    this.memoryPurgedOwners.set(owner, Date.now() + OWNER_INDEX_TTL_MS);
    const memoryKeys = this.memoryOwners.get(owner) ?? [];
    for (const key of memoryKeys) {
      this.memory.delete(key);
    }
    this.memoryOwners.delete(owner);

    const client = this.connection.readyClient();
    if (!client) {
      return;
    }
    await client.set(purgedOwnerKey(owner), '1', 'PX', OWNER_INDEX_TTL_MS);
    const index = ownerIndexKey(owner);
    const keys = await client.smembers(index);
    for (let i = 0; i < keys.length; i += PURGE_CHUNK_SIZE) {
      await client.del(...keys.slice(i, i + PURGE_CHUNK_SIZE));
    }
    await client.del(index);
  }

  private async writeIfAbsent(
    key: string,
    value: string,
    ttlMs: number,
    options: CacheWriteOptions = {},
  ): Promise<boolean> {
    const ttl = Math.max(1, Math.ceil(ttlMs));
    const client = this.clientFor(key, options);

    try {
      if (client) {
        if (options.owner) {
          return await this.setOwned(
            client,
            options.owner,
            key,
            value,
            ttl,
            'NX',
          );
        }
        return (await client.set(key, value, 'PX', ttl, 'NX')) === 'OK';
      }
    } catch (error) {
      this.failIfCoordinated(error, options);
      this.logger.warn(
        `Redis set-if-absent failed for ${cacheNamespace(key)}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    if (this.liveMemoryEntry(key) || this.isPurgedInMemory(options.owner)) {
      return false;
    }
    this.remember(key, value, ttl, options.owner);
    return true;
  }

  // The purge mark lives in Redis and is lost if it restarts; the deletion
  // ledger is not. Reading it after the write leaves no gap: a deletion that
  // commits later also purges later.
  private async discardIfOwnerDeleted(
    key: string,
    owner: string | undefined,
  ): Promise<boolean> {
    if (!owner || !this.deletions) {
      return false;
    }
    try {
      if (!(await this.deletions.wasDeleted(owner))) {
        return false;
      }
    } catch (error) {
      await this.discard(key);
      throw error;
    }
    await this.discard(key);
    await this.purgeOwner(owner);
    return true;
  }

  private async discard(key: string): Promise<void> {
    this.memory.delete(key);
    await this.connection.readyClient()?.del(key);
  }

  private async setOwned(
    client: Redis,
    owner: string,
    key: string,
    value: string,
    ttlMs: number,
    condition: 'NX' | '' = '',
  ): Promise<boolean> {
    const written = await client.eval(
      SET_OWNED_SCRIPT,
      3,
      purgedOwnerKey(owner),
      key,
      ownerIndexKey(owner),
      value,
      ttlMs,
      condition,
      OWNER_INDEX_TTL_MS,
    );
    return Number(written) === 1;
  }

  private remember(
    key: string,
    value: string,
    ttlMs: number,
    owner?: string,
  ): void {
    if (this.isPurgedInMemory(owner)) {
      return;
    }
    if (owner) {
      const keys = this.memoryOwners.get(owner) ?? new Set<string>();
      keys.add(key);
      this.memoryOwners.set(owner, keys);
    }
    this.memory.set(key, { value, expiresAt: Date.now() + ttlMs });
    this.sweeper ??= setInterval(
      () => this.sweepExpired(),
      MEMORY_SWEEP_INTERVAL_MS,
    ).unref();
  }

  private isPurgedInMemory(owner: string | undefined): boolean {
    if (!owner) {
      return false;
    }
    const until = this.memoryPurgedOwners.get(owner);
    return until !== undefined && until > Date.now();
  }

  private sweepExpired(): void {
    const now = Date.now();
    for (const [owner, until] of this.memoryPurgedOwners) {
      if (until <= now) {
        this.memoryPurgedOwners.delete(owner);
      }
    }
    for (const [key, entry] of this.memory) {
      if (entry.expiresAt <= now) {
        this.memory.delete(key);
      }
    }
    for (const [owner, keys] of this.memoryOwners) {
      for (const key of keys) {
        if (!this.memory.has(key)) {
          keys.delete(key);
        }
      }
      if (keys.size === 0) {
        this.memoryOwners.delete(owner);
      }
    }
    if (this.memory.size === 0) {
      clearInterval(this.sweeper);
      this.sweeper = undefined;
    }
  }

  private clientFor(key: string, options: CacheWriteOptions): Redis | null {
    const client = this.connection.readyClient();
    if (client || !options.coordination) {
      return client;
    }
    if (this.coordinationFallback === 'fail-closed') {
      throw new CoordinationUnavailableError();
    }
    this.logger.warn(
      `Redis unavailable; coordinating ${cacheNamespace(key)} in process memory (non-production only)`,
    );
    return null;
  }

  private async evalScript(
    client: Redis,
    options: CacheWriteOptions,
    script: string,
    key: string,
    ...args: (string | number)[]
  ): Promise<number> {
    try {
      return Number(await client.eval(script, 1, key, ...args));
    } catch (error) {
      this.failIfCoordinated(error, options);
      throw error;
    }
  }

  private failIfCoordinated(error: unknown, options: CacheWriteOptions): void {
    if (options.coordination && this.coordinationFallback === 'fail-closed') {
      throw new CoordinationUnavailableError({ cause: error });
    }
  }

  private liveMemoryEntry(
    key: string,
  ): { value: string; expiresAt: number } | null {
    const entry = this.memory.get(key);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt <= Date.now()) {
      this.memory.delete(key);
      return null;
    }
    return entry;
  }
}

function memoryFieldsMatch(
  raw: string,
  expected: Record<string, string>,
): boolean {
  let current: unknown;
  try {
    current = JSON.parse(raw);
  } catch {
    return false;
  }

  return Object.entries(expected).every(([path, value]) => {
    let node: unknown = current;
    for (const part of path.split('.')) {
      node =
        node !== null && typeof node === 'object'
          ? (node as Record<string, unknown>)[part]
          : undefined;
    }
    return node === value;
  });
}

function purgedOwnerKey(owner: string): string {
  return `${PURGED_OWNER_KEY_PREFIX}:${owner}`;
}

function ownerIndexKey(owner: string): string {
  return `${OWNER_INDEX_KEY_PREFIX}:${owner}`;
}
