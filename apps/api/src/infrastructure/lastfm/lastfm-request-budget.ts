import { Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import {
  throwIfGenerationCancelled,
  unlessCancelled,
} from '@/application/services/generation-cancellation';
import { GenerationCancelledError } from '@/domain/errors/generation-cancelled.error';
import type { RedisConnection } from '@/infrastructure/cache/redis-connection';
import { RedisLastFmBudgetStore } from './lastfm-budget.redis-store';
import {
  LASTFM_REQUEST_LIMITS,
  type LastFmAccessRefusal,
  type LastFmBudgetDecision,
  type LastFmBudgetStore,
  type LastFmBudgetUsage,
  type LastFmCooldown,
  type LastFmCooldownReason,
  type LastFmRequestLimits,
} from './lastfm-request-policy';

const USAGE_KEY_PREFIX = 'melofuse:lastfm-usage';
const MAX_BURST_WAIT_MS = 10_000;
const RATE_LIMIT_BACKOFF_BASE_MS = 60_000;
const RATE_LIMIT_BACKOFF_MAX_MS = 15 * 60 * 1000;
const RATE_LIMIT_STRIKE_TTL_MS = 30 * 60 * 1000;
const RETRY_AFTER_MAX_MS = 24 * 60 * 60 * 1000;
const ACCESS_REFUSED_COOLDOWN_MS = 5 * 60 * 1000;
const TRANSIENT_FAILURE_POLICY = {
  threshold: 5,
  cooldownMs: 30_000,
  failureTtlMs: 5 * 60 * 1000,
};
const MONTH_ALERT_PERCENTAGES = [50, 80];

export type LastFmClock = {
  now(): number;
  sleep(ms: number): Promise<void>;
};

const systemClock: LastFmClock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export type LastFmAdmission =
  | { admitted: true }
  | {
      admitted: false;
      category: LastFmCooldownReason | 'quota_unavailable';
      reason: 'local_budget' | 'local_cooldown' | 'coordination_unavailable';
      retryAfterSeconds: number | null;
    };

type RefusedDecision = Exclude<LastFmBudgetDecision, { outcome: 'admitted' }>;

export type LastFmBudgetCounters = {
  requests: number;
  burstWaits: number;
  budgetRejections: number;
  cooldownRejections: number;
  providerRateLimits: number;
  credentialRejections: number;
  accessDenials: number;
  transientFailures: number;
  coordinationRejections: number;
};

/**
 * The shared Last.fm request budget. Redis coordinates every instance; while it
 * is unavailable no request is admitted.
 */
export class LastFmRequestBudget {
  private readonly logger = new Logger(LastFmRequestBudget.name);
  private readonly limits: LastFmRequestLimits;
  private readonly clock: LastFmClock;
  private readonly prefix: string;
  private counters = emptyCounters();
  private redis: { client: Redis; store: RedisLastFmBudgetStore } | null = null;
  private readonly singleProcessStore: LastFmBudgetStore | null;
  private unrecordedCooldown: {
    reason: LastFmCooldownReason;
    until: number;
  } | null = null;

  constructor(
    private readonly connection: Pick<RedisConnection, 'readyClient'> | null,
    options: {
      limits?: LastFmRequestLimits;
      clock?: LastFmClock;
      keyPrefix?: string;
      /** Replaces Redis for a tool or test that runs as a single process. */
      store?: LastFmBudgetStore;
    } = {},
  ) {
    this.limits = options.limits ?? LASTFM_REQUEST_LIMITS;
    this.clock = options.clock ?? systemClock;
    this.prefix = options.keyPrefix ?? USAGE_KEY_PREFIX;
    this.singleProcessStore = options.store ?? null;
  }

  async acquire(): Promise<LastFmAdmission> {
    throwIfGenerationCancelled();
    const monthKey = this.monthKey();
    const decision = await this.admit(monthKey);
    if (decision.outcome !== 'admitted') {
      return this.rejection(decision);
    }
    this.alertOnMonthUsage(decision.monthCount);

    try {
      const refused = await this.waitForSlot(decision.waitMs);
      if (refused) {
        return this.rejection(refused);
      }
      throwIfGenerationCancelled();
    } catch (error) {
      if (error instanceof GenerationCancelledError) {
        await this.apply((store) =>
          store.release(monthKey, decision.reservationId),
        );
      }
      throw error;
    }

    this.counters.requests += 1;
    return { admitted: true };
  }

  /** Waits on the same clock the budget measures with. */
  async pause(ms: number): Promise<void> {
    throwIfGenerationCancelled();
    await unlessCancelled(this.clock.sleep(ms));
  }

  async succeeded(): Promise<void> {
    await this.apply((store) => store.recordSuccess());
  }

  /** Resolves the seconds no further request will be admitted. */
  async rateLimited(retryAfterMs: number | null): Promise<number> {
    this.counters.providerRateLimits += 1;
    const providerMs =
      retryAfterMs === null
        ? null
        : Math.min(Math.ceil(retryAfterMs), RETRY_AFTER_MAX_MS);
    const recorded = await this.apply((store) =>
      store.recordRateLimit({
        retryAfterMs: providerMs,
        baseMs: RATE_LIMIT_BACKOFF_BASE_MS,
        maxMs: RATE_LIMIT_BACKOFF_MAX_MS,
        strikeTtlMs: RATE_LIMIT_STRIKE_TTL_MS,
      }),
    );
    if (recorded) {
      return Math.ceil(recorded.value / 1000);
    }
    const ms = providerMs ?? RATE_LIMIT_BACKOFF_BASE_MS;
    this.holdCooldown('rate_limited', ms);
    return Math.ceil(ms / 1000);
  }

  /** Resolves `true` when this refusal opened the cooldown. */
  async accessRefused(refusal: LastFmAccessRefusal): Promise<boolean> {
    if (refusal === 'credentials_rejected') {
      this.counters.credentialRejections += 1;
    } else {
      this.counters.accessDenials += 1;
    }
    const recorded = await this.apply((store) =>
      store.openCooldown(refusal, ACCESS_REFUSED_COOLDOWN_MS),
    );
    if (recorded) {
      return recorded.value;
    }
    return this.holdCooldown(refusal, ACCESS_REFUSED_COOLDOWN_MS);
  }

  async transientFailure(): Promise<void> {
    this.counters.transientFailures += 1;
    await this.apply((store) =>
      store.recordTransientFailure(TRANSIENT_FAILURE_POLICY),
    );
  }

  /** Counters since the previous call, with the current window and month. */
  async takeUsage(): Promise<
    LastFmBudgetCounters &
      (LastFmBudgetUsage | { windowRequests: null; monthRequests: null })
  > {
    const counters = this.counters;
    this.counters = emptyCounters();
    const usage = await this.apply((store) =>
      store.usage(this.monthKey(), this.limits.windowMs),
    );
    return {
      ...counters,
      ...(usage?.value ?? { windowRequests: null, monthRequests: null }),
    };
  }

  /** Resolves the refusal that began while waiting for the reserved slot. */
  private async waitForSlot(waitMs: number): Promise<RefusedDecision | null> {
    if (waitMs <= 0) {
      return null;
    }
    throwIfGenerationCancelled();
    this.counters.burstWaits += 1;
    await unlessCancelled(this.clock.sleep(waitMs));
    return this.refusedWhileWaiting();
  }

  private async admit(monthKey: string): Promise<LastFmBudgetDecision> {
    const held = this.heldCooldown();
    if (held) {
      return { outcome: 'cooldown', ...held };
    }
    const decision = await this.apply((store) =>
      store.admit(monthKey, this.limits, MAX_BURST_WAIT_MS),
    );
    return decision?.value ?? { outcome: 'unavailable' };
  }

  /** A cooldown or a Redis outage that began after the slot was reserved. */
  private async refusedWhileWaiting(): Promise<RefusedDecision | null> {
    const held = this.heldCooldown();
    if (held) {
      return { outcome: 'cooldown', ...held };
    }
    const current = await this.apply((store) => store.cooldown());
    if (!current) {
      return { outcome: 'unavailable' };
    }
    return current.value ? { outcome: 'cooldown', ...current.value } : null;
  }

  private heldCooldown(): LastFmCooldown | null {
    const held = this.unrecordedCooldown;
    const waitMs = held ? held.until - this.clock.now() : 0;
    return held && waitMs > 0 ? { waitMs, reason: held.reason } : null;
  }

  /** Resolves `null` when no store could answer. */
  private async apply<T>(
    operation: (store: LastFmBudgetStore) => Promise<T>,
  ): Promise<{ value: T } | null> {
    const store = this.singleProcessStore ?? this.redisStore();
    if (store) {
      try {
        return { value: await operation(store) };
      } catch (error) {
        this.warnRedis(error);
      }
    }
    return null;
  }

  /** Remembers a provider refusal that Redis could not record. */
  private holdCooldown(reason: LastFmCooldownReason, ms: number): boolean {
    const now = this.clock.now();
    const held = this.unrecordedCooldown;
    const live = held && held.until > now ? held : null;
    if (!live || live.until < now + ms) {
      this.unrecordedCooldown = { reason, until: now + ms };
    }
    return live?.reason !== reason;
  }

  private redisStore(): RedisLastFmBudgetStore | null {
    const client = this.connection?.readyClient();
    if (!client) {
      return null;
    }
    if (this.redis?.client !== client) {
      this.redis = {
        client,
        store: new RedisLastFmBudgetStore(client, this.prefix),
      };
    }
    return this.redis.store;
  }

  private rejection(decision: RefusedDecision): LastFmAdmission {
    if (decision.outcome === 'cooldown') {
      this.counters.cooldownRejections += 1;
      return {
        admitted: false,
        category: decision.reason,
        reason: 'local_cooldown',
        retryAfterSeconds: Math.max(1, Math.ceil(decision.waitMs / 1000)),
      };
    }
    if (decision.outcome === 'unavailable') {
      this.counters.coordinationRejections += 1;
      return {
        admitted: false,
        category: 'quota_unavailable',
        reason: 'coordination_unavailable',
        retryAfterSeconds: null,
      };
    }
    this.counters.budgetRejections += 1;
    const waitMs =
      decision.outcome === 'month' ? this.msUntilNextMonth() : decision.waitMs;
    return {
      admitted: false,
      category: 'rate_limited',
      reason: 'local_budget',
      retryAfterSeconds: Math.max(1, Math.ceil(waitMs / 1000)),
    };
  }

  private alertOnMonthUsage(monthCount: number): void {
    const percentage = MONTH_ALERT_PERCENTAGES.find(
      (value) =>
        monthCount === Math.ceil((this.limits.monthLimit * value) / 100),
    );
    if (percentage !== undefined) {
      this.logger.warn(
        JSON.stringify({
          event: 'lastfm.month_budget',
          percentage,
          monthRequests: monthCount,
          monthLimit: this.limits.monthLimit,
        }),
      );
    }
  }

  private monthKey(): string {
    return new Date(this.clock.now()).toISOString().slice(0, 7);
  }

  private msUntilNextMonth(): number {
    const now = new Date(this.clock.now());
    const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
    return next - now.getTime();
  }

  private warnRedis(error: unknown): void {
    this.logger.warn(
      `Redis failed for the Last.fm budget; no request is admitted without it: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
}

function emptyCounters(): LastFmBudgetCounters {
  return {
    requests: 0,
    burstWaits: 0,
    budgetRejections: 0,
    cooldownRejections: 0,
    providerRateLimits: 0,
    credentialRejections: 0,
    accessDenials: 0,
    transientFailures: 0,
    coordinationRejections: 0,
  };
}
