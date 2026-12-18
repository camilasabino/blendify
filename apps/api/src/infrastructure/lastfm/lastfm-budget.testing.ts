import { MemoryLastFmBudgetStore } from './lastfm-budget.memory-store';
import { LastFmRequestBudget, type LastFmClock } from './lastfm-request-budget';
import type { LastFmRequestLimits } from './lastfm-request-policy';

export function fakeClock(start = Date.UTC(2026, 0, 15)): LastFmClock & {
  advance(ms: number): void;
  readonly slept: number[];
} {
  let now = start;
  const slept: number[] = [];
  return {
    slept,
    now: () => now,
    advance: (ms) => {
      now += ms;
    },
    sleep: (ms) => {
      slept.push(ms);
      now += ms;
      return Promise.resolve();
    },
  };
}

/** Lets concurrent waiters resolve in the order their timers would fire. */
export function virtualClock(start = Date.UTC(2026, 0, 15)): LastFmClock & {
  run(work: Promise<unknown>): Promise<void>;
  elapsedMs(): number;
} {
  let now = start;
  const timers: { at: number; resolve: () => void }[] = [];
  return {
    now: () => now,
    sleep: (ms) =>
      new Promise((resolve) => timers.push({ at: now + ms, resolve })),
    elapsedMs: () => now - start,
    run: async (work) => {
      let done = false;
      const finished = work.then(() => {
        done = true;
      });
      while (!done) {
        await new Promise((resolve) => setImmediate(resolve));
        timers.sort((a, b) => a.at - b.at);
        const next = timers.shift();
        if (next) {
          now = next.at;
          next.resolve();
        }
      }
      await finished;
    },
  };
}

export function memoryBudget(
  clock: LastFmClock = fakeClock(),
  limits?: LastFmRequestLimits,
): LastFmRequestBudget {
  return new LastFmRequestBudget(null, {
    clock,
    limits,
    store: new MemoryLastFmBudgetStore(() => clock.now()),
  });
}
