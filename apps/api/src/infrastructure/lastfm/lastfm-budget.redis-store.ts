import { randomUUID } from 'node:crypto';
import type Redis from 'ioredis';
import type {
  LastFmBackoff,
  LastFmBudgetDecision,
  LastFmBudgetStore,
  LastFmBudgetUsage,
  LastFmCooldown,
  LastFmCooldownReason,
  LastFmFailureThreshold,
  LastFmRequestLimits,
} from './lastfm-request-policy';

const MONTH_KEY_TTL_MS = 40 * 24 * 60 * 60 * 1000;

const REDIS_NOW_MS = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
`;

const ADMIT_SCRIPT = `${REDIS_NOW_MS}
local cooldown = redis.call('PTTL', KEYS[3])
if cooldown > 0 then return {'cooldown', cooldown, redis.call('GET', KEYS[3])} end
local windowMs = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - windowMs)
local month = tonumber(redis.call('GET', KEYS[2]) or '0')
if month >= tonumber(ARGV[6]) then return {'month', 0} end
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[3]) then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return {'window', tonumber(oldest[2]) + windowMs - now}
end
local burstMs = tonumber(ARGV[4])
local burstLimit = tonumber(ARGV[5])
local slot = now
if redis.call('ZCARD', KEYS[1]) >= burstLimit then
  local previous = redis.call('ZRANGE', KEYS[1], -burstLimit, -burstLimit, 'WITHSCORES')
  slot = math.max(now, tonumber(previous[2]) + burstMs)
end
if slot - now > tonumber(ARGV[8]) then return {'burst', slot - now} end
redis.call('ZADD', KEYS[1], slot, ARGV[1])
redis.call('PEXPIRE', KEYS[1], windowMs + slot - now)
month = redis.call('INCR', KEYS[2])
if month == 1 then redis.call('PEXPIRE', KEYS[2], ARGV[7]) end
return {'admitted', month, slot - now}
`;

const RELEASE_SCRIPT = `
if redis.call('ZREM', KEYS[1], ARGV[1]) == 0 then return 0 end
if tonumber(redis.call('GET', KEYS[2]) or '0') > 0 then redis.call('DECR', KEYS[2]) end
return 1
`;

const COOLDOWN_STATE_SCRIPT = `
local remaining = redis.call('PTTL', KEYS[1])
if remaining <= 0 then return {} end
return {remaining, redis.call('GET', KEYS[1])}
`;

const COOLDOWN_SCRIPT = `
local remaining = redis.call('PTTL', KEYS[1])
local opened = remaining <= 0 or redis.call('GET', KEYS[1]) ~= ARGV[1]
if remaining < tonumber(ARGV[2]) then
  redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2])
end
if opened then return 1 end
return 0
`;

const RATE_LIMIT_SCRIPT = `
local remaining = redis.call('PTTL', KEYS[1])
local ms = tonumber(ARGV[1])
if ms <= 0 then
  if remaining > 0 and redis.call('GET', KEYS[1]) == 'rate_limited' then
    return remaining
  end
  local strikes = redis.call('INCR', KEYS[2])
  redis.call('PEXPIRE', KEYS[2], ARGV[4])
  ms = math.min(tonumber(ARGV[2]) * 2 ^ (strikes - 1), tonumber(ARGV[3]))
end
if remaining >= ms then return remaining end
redis.call('SET', KEYS[1], 'rate_limited', 'PX', ms)
return ms
`;

const TRANSIENT_FAILURE_SCRIPT = `
local failures = redis.call('INCR', KEYS[1])
redis.call('PEXPIRE', KEYS[1], ARGV[3])
if failures < tonumber(ARGV[1]) then return 0 end
redis.call('DEL', KEYS[1])
if redis.call('PTTL', KEYS[2]) < tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], 'provider_server', 'PX', ARGV[2])
end
return 1
`;

export class RedisLastFmBudgetStore implements LastFmBudgetStore {
  private readonly windowKey: string;
  private readonly cooldownKey: string;
  private readonly strikesKey: string;
  private readonly failuresKey: string;

  constructor(
    private readonly client: Redis,
    private readonly prefix: string,
  ) {
    this.windowKey = `${prefix}:window`;
    this.cooldownKey = `${prefix}:cooldown`;
    this.strikesKey = `${prefix}:strikes`;
    this.failuresKey = `${prefix}:failures`;
  }

  async admit(
    monthKey: string,
    limits: LastFmRequestLimits,
    maxWaitMs: number,
  ): Promise<LastFmBudgetDecision> {
    const reservationId = randomUUID();
    const [outcome, value, detail] = (await this.client.eval(
      ADMIT_SCRIPT,
      3,
      this.windowKey,
      this.monthCounterKey(monthKey),
      this.cooldownKey,
      reservationId,
      limits.windowMs,
      limits.windowLimit,
      limits.burstMs,
      limits.burstLimit,
      limits.monthLimit,
      MONTH_KEY_TTL_MS,
      maxWaitMs,
    )) as [LastFmBudgetDecision['outcome'], number, unknown];

    if (outcome === 'admitted') {
      return {
        outcome,
        reservationId,
        monthCount: value,
        waitMs: Number(detail),
      };
    }
    if (outcome === 'cooldown') {
      return {
        outcome,
        waitMs: value,
        reason: detail as LastFmCooldownReason,
      };
    }
    return { outcome: outcome as 'burst' | 'window' | 'month', waitMs: value };
  }

  async release(monthKey: string, reservationId: string): Promise<void> {
    await this.client.eval(
      RELEASE_SCRIPT,
      2,
      this.windowKey,
      this.monthCounterKey(monthKey),
      reservationId,
    );
  }

  async cooldown(): Promise<LastFmCooldown | null> {
    const [waitMs, reason] = (await this.client.eval(
      COOLDOWN_STATE_SCRIPT,
      1,
      this.cooldownKey,
    )) as [number?, LastFmCooldownReason?];
    return waitMs && reason ? { waitMs, reason } : null;
  }

  async openCooldown(
    reason: LastFmCooldownReason,
    ms: number,
  ): Promise<boolean> {
    const opened = await this.client.eval(
      COOLDOWN_SCRIPT,
      1,
      this.cooldownKey,
      reason,
      ms,
    );
    return Number(opened) === 1;
  }

  async recordRateLimit(backoff: LastFmBackoff): Promise<number> {
    const remaining = await this.client.eval(
      RATE_LIMIT_SCRIPT,
      2,
      this.cooldownKey,
      this.strikesKey,
      backoff.retryAfterMs ?? 0,
      backoff.baseMs,
      backoff.maxMs,
      backoff.strikeTtlMs,
    );
    return Number(remaining);
  }

  async recordTransientFailure(policy: LastFmFailureThreshold): Promise<void> {
    await this.client.eval(
      TRANSIENT_FAILURE_SCRIPT,
      2,
      this.failuresKey,
      this.cooldownKey,
      policy.threshold,
      policy.cooldownMs,
      policy.failureTtlMs,
    );
  }

  async recordSuccess(): Promise<void> {
    await this.client.del(this.strikesKey, this.failuresKey);
  }

  async usage(monthKey: string, windowMs: number): Promise<LastFmBudgetUsage> {
    const [seconds, microseconds] = await this.client.time();
    const now =
      Number(seconds) * 1000 + Math.floor(Number(microseconds) / 1000);
    const [windowRequests, monthRequests] = await Promise.all([
      this.client.zcount(this.windowKey, `(${now - windowMs}`, '+inf'),
      this.client.get(this.monthCounterKey(monthKey)),
    ]);
    return { windowRequests, monthRequests: Number(monthRequests ?? 0) };
  }

  private monthCounterKey(monthKey: string): string {
    return `${this.prefix}:month:${monthKey}`;
  }
}
