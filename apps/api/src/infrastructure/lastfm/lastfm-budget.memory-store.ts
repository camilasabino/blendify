import { randomUUID } from 'node:crypto';
import type {
  LastFmBackoff,
  LastFmBudgetDecision,
  LastFmBudgetStore,
  LastFmBudgetUsage,
  LastFmCooldown as CooldownState,
  LastFmCooldownReason,
  LastFmFailureThreshold,
  LastFmRequestLimits,
} from './lastfm-request-policy';

type Cooldown = { reason: LastFmCooldownReason; until: number };

/** One process's history. Coordinates nothing: only for single-process use. */
export class MemoryLastFmBudgetStore implements LastFmBudgetStore {
  private requests: { id: string; slot: number }[] = [];
  private month = { key: '', count: 0 };
  private activeCooldown: Cooldown | null = null;
  private strikes = { count: 0, expiresAt: 0 };
  private failures = { count: 0, expiresAt: 0 };

  constructor(private readonly now: () => number) {}

  admit(
    monthKey: string,
    limits: LastFmRequestLimits,
    maxWaitMs: number,
  ): Promise<LastFmBudgetDecision> {
    return Promise.resolve(this.decide(monthKey, limits, maxWaitMs));
  }

  release(monthKey: string, reservationId: string): Promise<void> {
    const index = this.requests.findIndex(
      (request) => request.id === reservationId,
    );
    if (index >= 0) {
      this.requests.splice(index, 1);
      if (this.month.key === monthKey && this.month.count > 0) {
        this.month.count -= 1;
      }
    }
    return Promise.resolve();
  }

  cooldown(): Promise<CooldownState | null> {
    const cooling = this.liveCooldown();
    return Promise.resolve(
      cooling
        ? { waitMs: cooling.until - this.now(), reason: cooling.reason }
        : null,
    );
  }

  private decide(
    monthKey: string,
    limits: LastFmRequestLimits,
    maxWaitMs: number,
  ): LastFmBudgetDecision {
    const now = this.now();
    const cooling = this.liveCooldown();
    if (cooling) {
      return {
        outcome: 'cooldown',
        waitMs: cooling.until - now,
        reason: cooling.reason,
      };
    }
    this.trim(limits.windowMs);
    if (this.monthCount(monthKey) >= limits.monthLimit) {
      return { outcome: 'month', waitMs: 0 };
    }
    if (this.requests.length >= limits.windowLimit) {
      return {
        outcome: 'window',
        waitMs: this.requests[0].slot + limits.windowMs - now,
      };
    }
    const previous = this.requests[this.requests.length - limits.burstLimit];
    const slot =
      previous === undefined
        ? now
        : Math.max(now, previous.slot + limits.burstMs);
    if (slot - now > maxWaitMs) {
      return { outcome: 'burst', waitMs: slot - now };
    }
    const reservationId = randomUUID();
    this.requests.push({ id: reservationId, slot });
    this.month = { key: monthKey, count: this.monthCount(monthKey) + 1 };
    return {
      outcome: 'admitted',
      reservationId,
      monthCount: this.month.count,
      waitMs: slot - now,
    };
  }

  openCooldown(reason: LastFmCooldownReason, ms: number): Promise<boolean> {
    return Promise.resolve(this.cool(reason, ms));
  }

  private cool(reason: LastFmCooldownReason, ms: number): boolean {
    const current = this.liveCooldown();
    const until = this.now() + ms;
    if (!current || current.until < until) {
      this.activeCooldown = { reason, until };
    }
    return current?.reason !== reason;
  }

  recordRateLimit(backoff: LastFmBackoff): Promise<number> {
    return Promise.resolve(this.rateLimit(backoff));
  }

  private rateLimit(backoff: LastFmBackoff): number {
    const now = this.now();
    const current = this.liveCooldown();
    let ms = backoff.retryAfterMs ?? 0;
    if (ms <= 0) {
      if (current?.reason === 'rate_limited') {
        return current.until - now;
      }
      const count = (this.strikes.expiresAt > now ? this.strikes.count : 0) + 1;
      this.strikes = { count, expiresAt: now + backoff.strikeTtlMs };
      ms = Math.min(backoff.baseMs * 2 ** (count - 1), backoff.maxMs);
    }
    if (current && current.until - now >= ms) {
      return current.until - now;
    }
    this.activeCooldown = { reason: 'rate_limited', until: now + ms };
    return ms;
  }

  async recordTransientFailure(policy: LastFmFailureThreshold): Promise<void> {
    const now = this.now();
    const count = (this.failures.expiresAt > now ? this.failures.count : 0) + 1;
    this.failures = { count, expiresAt: now + policy.failureTtlMs };
    if (count >= policy.threshold) {
      this.failures = { count: 0, expiresAt: 0 };
      await this.openCooldown('provider_server', policy.cooldownMs);
    }
  }

  recordSuccess(): Promise<void> {
    this.strikes = { count: 0, expiresAt: 0 };
    this.failures = { count: 0, expiresAt: 0 };
    return Promise.resolve();
  }

  usage(monthKey: string, windowMs: number): Promise<LastFmBudgetUsage> {
    this.trim(windowMs);
    return Promise.resolve({
      windowRequests: this.requests.length,
      monthRequests: this.monthCount(monthKey),
    });
  }

  private monthCount(monthKey: string): number {
    return this.month.key === monthKey ? this.month.count : 0;
  }

  private trim(windowMs: number): void {
    const oldest = this.now() - windowMs;
    while (this.requests.length > 0 && this.requests[0].slot <= oldest) {
      this.requests.shift();
    }
  }

  private liveCooldown(): Cooldown | null {
    if (this.activeCooldown && this.activeCooldown.until <= this.now()) {
      this.activeCooldown = null;
    }
    return this.activeCooldown;
  }
}
