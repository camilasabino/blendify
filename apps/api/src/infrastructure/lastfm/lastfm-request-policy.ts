// Last.fm API ToS 4.4 allows an average of 2 req/s over any rolling five
// minutes (600) and 50,000 per calendar month, across every key and app of the
// account. These ceilings keep a margin for use this process cannot count.
export const LASTFM_REQUEST_LIMITS = {
  windowMs: 5 * 60 * 1000,
  windowLimit: 540,
  monthLimit: 45_000,
  burstMs: 1000,
  burstLimit: 5,
} as const;

export type LastFmRequestLimits = {
  windowMs: number;
  windowLimit: number;
  monthLimit: number;
  burstMs: number;
  burstLimit: number;
};

export type LastFmCooldownReason =
  'rate_limited' | 'credentials_rejected' | 'access_denied' | 'provider_server';

export type LastFmAccessRefusal = 'credentials_rejected' | 'access_denied';

export type LastFmBudgetDecision =
  /** A reserved slot: the request may be sent `waitMs` from now. */
  | {
      outcome: 'admitted';
      reservationId: string;
      monthCount: number;
      waitMs: number;
    }
  | { outcome: 'burst' | 'window' | 'month'; waitMs: number }
  | { outcome: 'cooldown'; waitMs: number; reason: LastFmCooldownReason }
  | { outcome: 'unavailable' };

export type LastFmCooldown = {
  waitMs: number;
  reason: LastFmCooldownReason;
};

export type LastFmBackoff = {
  retryAfterMs: number | null;
  baseMs: number;
  maxMs: number;
  strikeTtlMs: number;
};

export type LastFmFailureThreshold = {
  threshold: number;
  cooldownMs: number;
  failureTtlMs: number;
};

export type LastFmBudgetUsage = {
  windowRequests: number;
  monthRequests: number;
};

export interface LastFmBudgetStore {
  /** Reserves a slot in arrival order, unless it is further than `maxWaitMs`. */
  admit(
    monthKey: string,
    limits: LastFmRequestLimits,
    maxWaitMs: number,
  ): Promise<LastFmBudgetDecision>;
  /**
   * Gives back a slot whose request was never sent. Releasing the same slot
   * again changes nothing.
   */
  release(monthKey: string, reservationId: string): Promise<void>;
  cooldown(): Promise<LastFmCooldown | null>;
  /** Resolves `true` when this call opened the cooldown. */
  openCooldown(reason: LastFmCooldownReason, ms: number): Promise<boolean>;
  /** Resolves the remaining cooldown after a provider rate limit. */
  recordRateLimit(backoff: LastFmBackoff): Promise<number>;
  recordTransientFailure(policy: LastFmFailureThreshold): Promise<void>;
  recordSuccess(): Promise<void>;
  usage(monthKey: string, windowMs: number): Promise<LastFmBudgetUsage>;
}
