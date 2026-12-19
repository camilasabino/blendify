import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError } from 'axios';
import { runCancellable } from '@/application/services/generation-cancellation';
import { GenerationCancelledError } from '@/domain/errors/generation-cancelled.error';
import { fakeClock } from './lastfm-budget.testing';
import { MemoryLastFmBudgetStore } from './lastfm-budget.memory-store';
import type { LastFmCache } from './lastfm-cache';
import { LastFmRequestBudget } from './lastfm-request-budget';
import type { LastFmRequestLimits } from './lastfm-request-policy';
import { LastFmClient } from './lastfm.client';

const mockCreateOutboundHttp = jest.fn((..._args: unknown[]) => ({}));

jest.mock('@/infrastructure/http/outbound-http.logging', () => ({
  createOutboundHttp: (...args: unknown[]) => mockCreateOutboundHttp(...args),
}));

const LIMITS: LastFmRequestLimits = {
  windowMs: 60_000,
  windowLimit: 100,
  monthLimit: 100,
  burstMs: 1000,
  burstLimit: 1,
};

function budgetWith(sleep?: (ms: number) => Promise<void>) {
  const clock = fakeClock();
  const store = new MemoryLastFmBudgetStore(() => clock.now());
  const budget = new LastFmRequestBudget(null, {
    limits: LIMITS,
    clock: sleep ? { now: () => clock.now(), sleep } : clock,
    store,
  });
  return { budget, store, clock };
}

describe('Last.fm requests of a cancelled generation', () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  it('gives back a slot it was still waiting for', async () => {
    const controller = new AbortController();
    const { budget } = budgetWith(() => new Promise(() => undefined));
    await budget.acquire();

    const waiting = runCancellable(controller.signal, () => budget.acquire());
    await new Promise((resolve) => setImmediate(resolve));
    controller.abort();

    await expect(waiting).rejects.toThrow(GenerationCancelledError);
    await expect(budget.takeUsage()).resolves.toMatchObject({
      requests: 1,
      windowRequests: 1,
      monthRequests: 1,
    });
  });

  it('returns a reservation only once', async () => {
    const { store } = budgetWith();
    const first = await store.admit('2026-01', LIMITS, 10_000);
    await store.admit('2026-01', LIMITS, 10_000);
    if (first.outcome !== 'admitted') {
      throw new Error('expected an admission');
    }

    await store.release('2026-01', first.reservationId);
    await store.release('2026-01', first.reservationId);

    await expect(store.usage('2026-01', 60_000)).resolves.toEqual({
      windowRequests: 1,
      monthRequests: 1,
    });
  });

  it('stays open while a parallel lookup is still in flight', async () => {
    const controller = new AbortController();
    let fail!: (error: Error) => void;
    const get = jest.fn(
      () =>
        new Promise((_, reject) => {
          fail = reject;
        }),
    );
    mockCreateOutboundHttp.mockReturnValueOnce({ get });
    const { budget } = budgetWith(() => new Promise(() => undefined));
    const client = new LastFmClient(
      new ConfigService({ LASTFM_API_KEY: 'test-key' }),
      { getJson: () => Promise.resolve(null) } as unknown as LastFmCache,
      budget,
    );
    const run = runCancellable(controller.signal, () =>
      Promise.all([
        client.getTopArtistsForTag('rock'),
        client.getTopArtistsForTag('jazz'),
      ]),
    );
    const settled = jest.fn();
    void run.catch(settled);
    await new Promise((resolve) => setImmediate(resolve));

    controller.abort();
    await new Promise((resolve) => setImmediate(resolve));
    expect(get).toHaveBeenCalledTimes(1);
    expect(settled).not.toHaveBeenCalled();

    fail(new AxiosError('reset', 'ECONNRESET'));
    await expect(run).rejects.toThrow(GenerationCancelledError);
  });

  it('reserves nothing once cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    const { budget } = budgetWith();

    await expect(
      runCancellable(controller.signal, () => budget.acquire()),
    ).rejects.toThrow(GenerationCancelledError);
    await expect(budget.takeUsage()).resolves.toMatchObject({
      monthRequests: 0,
    });
  });

  it('keeps the provider cooldown but does not retry an in-flight failure', async () => {
    const controller = new AbortController();
    const get = jest.fn(() => {
      controller.abort();
      return Promise.reject(new AxiosError('reset', 'ECONNRESET'));
    });
    mockCreateOutboundHttp.mockReturnValueOnce({ get });
    const { budget } = budgetWith();
    const transientFailure = jest.spyOn(budget, 'transientFailure');
    const setJson = jest.fn(() => Promise.resolve());
    const client = new LastFmClient(
      new ConfigService({ LASTFM_API_KEY: 'test-key' }),
      {
        getJson: () => Promise.resolve(null),
        setJson,
      } as unknown as LastFmCache,
      budget,
    );

    await expect(
      runCancellable(controller.signal, () =>
        client.getTopArtistsForTag('rock'),
      ),
    ).rejects.toThrow(GenerationCancelledError);

    expect(get).toHaveBeenCalledTimes(1);
    expect(transientFailure).toHaveBeenCalledTimes(1);
    expect(setJson).not.toHaveBeenCalled();
  });
});
