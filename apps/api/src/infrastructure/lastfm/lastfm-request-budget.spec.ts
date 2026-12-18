import { Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import { fakeClock, memoryBudget, virtualClock } from './lastfm-budget.testing';
import { LastFmRequestBudget } from './lastfm-request-budget';
import {
  LASTFM_REQUEST_LIMITS,
  type LastFmRequestLimits,
} from './lastfm-request-policy';

const MINUTE_MS = 60 * 1000;
const HTTP_LATENCY_MS = 200;

const SMALL_LIMITS: LastFmRequestLimits = {
  windowMs: 5 * MINUTE_MS,
  windowLimit: 1000,
  monthLimit: 10,
  burstMs: 1000,
  burstLimit: 1000,
};

describe('LastFmRequestBudget', () => {
  let warn: jest.SpiedFunction<typeof Logger.prototype.warn>;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    warn.mockRestore();
  });

  async function admitted(
    budget: LastFmRequestBudget,
    count: number,
  ): Promise<void> {
    for (let index = 0; index < count; index += 1) {
      await expect(budget.acquire()).resolves.toEqual({ admitted: true });
    }
  }

  it('refuses request 541 of a rolling window and admits again as it slides', async () => {
    const clock = fakeClock();
    const budget = memoryBudget(clock);

    await admitted(budget, LASTFM_REQUEST_LIMITS.windowLimit);

    const refused = await budget.acquire();
    expect(refused).toMatchObject({
      admitted: false,
      category: 'rate_limited',
      reason: 'local_budget',
    });
    if (!refused.admitted) {
      clock.advance((refused.retryAfterSeconds ?? 0) * 1000);
    }
    await expect(budget.acquire()).resolves.toEqual({ admitted: true });
  });

  it('makes a burst wait for a slot instead of refusing it', async () => {
    const clock = fakeClock();
    const budget = memoryBudget(clock);

    await admitted(budget, LASTFM_REQUEST_LIMITS.burstLimit);
    expect(clock.slept).toEqual([]);

    await admitted(budget, 1);
    expect(clock.slept).toEqual([LASTFM_REQUEST_LIMITS.burstMs]);
  });

  it('stops at the month ceiling until the next UTC month', async () => {
    const clock = fakeClock(Date.UTC(2026, 0, 31, 23, 59));
    const budget = memoryBudget(clock, SMALL_LIMITS);
    await admitted(budget, SMALL_LIMITS.monthLimit);

    await expect(budget.acquire()).resolves.toEqual({
      admitted: false,
      category: 'rate_limited',
      reason: 'local_budget',
      retryAfterSeconds: 60,
    });

    clock.advance(MINUTE_MS);
    await expect(budget.acquire()).resolves.toEqual({ admitted: true });
  });

  it('warns once at half and at four fifths of the month ceiling', async () => {
    const budget = memoryBudget(fakeClock(), SMALL_LIMITS);

    await admitted(budget, SMALL_LIMITS.monthLimit);

    expect(warn.mock.calls.map(([line]) => JSON.parse(String(line)))).toEqual([
      {
        event: 'lastfm.month_budget',
        percentage: 50,
        monthRequests: 5,
        monthLimit: 10,
      },
      {
        event: 'lastfm.month_budget',
        percentage: 80,
        monthRequests: 8,
        monthLimit: 10,
      },
    ]);
  });

  it('doubles the cooldown of repeated rate limits up to 15 minutes and resets on success', async () => {
    const clock = fakeClock();
    const budget = memoryBudget(clock);
    const waits: number[] = [];

    for (let index = 0; index < 6; index += 1) {
      const seconds = await budget.rateLimited(null);
      waits.push(seconds);
      clock.advance(seconds * 1000);
    }
    await budget.succeeded();

    expect(waits).toEqual([60, 120, 240, 480, 900, 900]);
    await expect(budget.rateLimited(null)).resolves.toBe(60);
  });

  it('does not escalate for requests already in flight when the cooldown opened', async () => {
    const budget = memoryBudget();

    await budget.rateLimited(null);

    await expect(budget.rateLimited(null)).resolves.toBe(60);
  });

  it('refuses requests for as long as Retry-After asks', async () => {
    const clock = fakeClock();
    const budget = memoryBudget(clock);

    await expect(budget.rateLimited(90_000)).resolves.toBe(90);

    await expect(budget.acquire()).resolves.toEqual({
      admitted: false,
      category: 'rate_limited',
      reason: 'local_cooldown',
      retryAfterSeconds: 90,
    });
    clock.advance(90_000);
    await expect(budget.acquire()).resolves.toEqual({ admitted: true });
  });

  it('pauses for five minutes after an access rejection and reports it once', async () => {
    const clock = fakeClock();
    const budget = memoryBudget(clock);

    await expect(budget.accessRefused('credentials_rejected')).resolves.toBe(
      true,
    );
    await expect(budget.accessRefused('credentials_rejected')).resolves.toBe(
      false,
    );

    await expect(budget.acquire()).resolves.toMatchObject({
      admitted: false,
      category: 'credentials_rejected',
      retryAfterSeconds: 300,
    });
    clock.advance(5 * MINUTE_MS);
    await expect(budget.acquire()).resolves.toEqual({ admitted: true });
  });

  it('pauses for 30 seconds after five consecutive transient failures', async () => {
    const budget = memoryBudget();

    for (let index = 0; index < 4; index += 1) {
      await budget.transientFailure();
    }
    await budget.succeeded();
    for (let index = 0; index < 4; index += 1) {
      await budget.transientFailure();
    }
    await expect(budget.acquire()).resolves.toEqual({ admitted: true });

    await budget.transientFailure();

    await expect(budget.acquire()).resolves.toMatchObject({
      admitted: false,
      category: 'provider_server',
      retryAfterSeconds: 30,
    });
  });

  const UNAVAILABLE = {
    admitted: false,
    category: 'quota_unavailable',
    reason: 'coordination_unavailable',
    retryAfterSeconds: null,
  };

  function failingRedis(): Redis {
    const reject = jest.fn().mockRejectedValue(new Error('connection lost'));
    return { eval: reject, del: reject, time: reject } as unknown as Redis;
  }

  it.each([
    ['there is no connection', null],
    ['Redis is not ready', { readyClient: () => null }],
    ['Redis fails', { readyClient: failingRedis }],
  ])('admits nothing when %s', async (_, connection) => {
    const budget = new LastFmRequestBudget(connection, { clock: fakeClock() });

    await expect(budget.acquire()).resolves.toEqual(UNAVAILABLE);
    await expect(budget.takeUsage()).resolves.toMatchObject({
      requests: 0,
      coordinationRejections: 1,
      windowRequests: null,
      monthRequests: null,
    });
  });

  it('keeps a refusal it could not record once Redis is back', async () => {
    const clock = fakeClock();
    const redis = jest
      .fn()
      .mockImplementation((script: string) =>
        Promise.resolve(script.includes('ZADD') ? ['admitted', 1, 0] : []),
      );
    let client = failingRedis();
    const budget = new LastFmRequestBudget(
      { readyClient: () => client },
      { clock },
    );
    await expect(budget.rateLimited(90_000)).resolves.toBe(90);

    client = { eval: redis } as unknown as Redis;

    await expect(budget.acquire()).resolves.toMatchObject({
      admitted: false,
      category: 'rate_limited',
      retryAfterSeconds: 90,
    });
    expect(redis).not.toHaveBeenCalled();
    clock.advance(90_000);
    await expect(budget.acquire()).resolves.toEqual({ admitted: true });
  });

  const ONE_PER_SECOND = {
    ...SMALL_LIMITS,
    monthLimit: 100,
    burstLimit: 1,
  };

  it('serves waiters in arrival order and refuses a wait over 10 seconds at once', async () => {
    const clock = virtualClock();
    const budget = memoryBudget(clock, ONE_PER_SECOND);
    const waits: (number | 'refused')[] = [];

    await clock.run(
      Promise.all(
        Array.from({ length: 12 }, async (_, index) => {
          const before = clock.now();
          const admission = await budget.acquire();
          waits[index] = admission.admitted ? clock.now() - before : 'refused';
        }),
      ),
    );

    expect(waits).toEqual([
      0,
      1000,
      2000,
      3000,
      4000,
      5000,
      6000,
      7000,
      8000,
      9000,
      10_000,
      'refused',
    ]);
  });

  it.each([
    ['rate_limited', (budget: LastFmRequestBudget) => budget.rateLimited(null)],
    [
      'credentials_rejected',
      (budget: LastFmRequestBudget) =>
        budget.accessRefused('credentials_rejected'),
    ],
    [
      'access_denied',
      (budget: LastFmRequestBudget) => budget.accessRefused('access_denied'),
    ],
    [
      'provider_server',
      async (budget: LastFmRequestBudget) => {
        for (let index = 0; index < 5; index += 1) {
          await budget.transientFailure();
        }
      },
    ],
  ])(
    'does not send a reserved request if a %s cooldown opens while it waits',
    async (category, open) => {
      const clock = virtualClock();
      const budget = memoryBudget(clock, ONE_PER_SECOND);
      await budget.acquire();
      const waiting = budget.acquire();

      await open(budget);
      await clock.run(waiting);

      await expect(waiting).resolves.toMatchObject({
        admitted: false,
        category,
        reason: 'local_cooldown',
      });
    },
  );

  it('does not send a reserved request if Redis is lost while it waits', async () => {
    const clock = virtualClock();
    const client = {
      eval: jest.fn().mockResolvedValue(['admitted', 1, 1000]),
    } as unknown as Redis;
    let live: Redis | null = client;
    const budget = new LastFmRequestBudget(
      { readyClient: () => live },
      { clock },
    );
    const waiting = budget.acquire();

    live = null;
    await clock.run(waiting);

    await expect(waiting).resolves.toEqual(UNAVAILABLE);
  });

  it.each([
    ['one generation', 4, 75, 60_000],
    ['the six generations production allows', 24, 20, 96_000],
  ])(
    'spaces %s at the burst rate with no refusal',
    async (_, callers, requestsEach, expectedMs) => {
      const clock = virtualClock();
      const budget = memoryBudget(clock);
      let longestWaitMs = 0;
      let refused = 0;

      await clock.run(
        Promise.all(
          Array.from({ length: callers }, async () => {
            for (let index = 0; index < requestsEach; index += 1) {
              const before = clock.now();
              const admission = await budget.acquire();
              refused += admission.admitted ? 0 : 1;
              longestWaitMs = Math.max(longestWaitMs, clock.now() - before);
              await clock.sleep(HTTP_LATENCY_MS);
            }
          }),
        ),
      );

      expect(refused).toBe(0);
      expect(longestWaitMs).toBeLessThanOrEqual(callers === 4 ? 1000 : 5000);
      expect(clock.elapsedMs()).toBeLessThanOrEqual(expectedMs);
    },
  );

  it('reports counters once and keeps the current totals', async () => {
    const budget = memoryBudget(fakeClock(), SMALL_LIMITS);
    await admitted(budget, 2);
    await budget.rateLimited(null);
    await budget.acquire();

    await expect(budget.takeUsage()).resolves.toMatchObject({
      requests: 2,
      cooldownRejections: 1,
      providerRateLimits: 1,
      windowRequests: 2,
      monthRequests: 2,
    });
    await expect(budget.takeUsage()).resolves.toMatchObject({
      requests: 0,
      providerRateLimits: 0,
      monthRequests: 2,
    });
  });
});
