import { Logger } from '@nestjs/common';
import {
  AxiosError,
  AxiosHeaders,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import {
  currentCancellationSignal,
  runCancellable,
} from '@/application/services/generation-cancellation';
import { GenerationCancelledError } from '@/domain/errors/generation-cancelled.error';
import type { SpotifyTokenService } from '@/infrastructure/auth/spotify-token.service';
import { waitUntil } from '@/wait-until.testing';
import { InFlightRequests } from './in-flight-requests';
import { SpotifyApiClient } from './spotify-api.client';
import { createFakeSpotifyCatalog } from './spotify-catalog.fake.testing';
import {
  __resetSpotifyRateLimitForTests,
  isSpotifyQuotaBlocked,
} from './spotify-rate-limit';

type Pending = {
  url: string;
  reply(status: number, headers?: Record<string, string>): void;
};

const nextTick = () => new Promise((resolve) => setImmediate(resolve));

function heldSpotify() {
  const pending: Pending[] = [];
  const adapter: AxiosAdapter = (config: InternalAxiosRequestConfig) =>
    new Promise((resolve, reject) => {
      pending.push({
        url: config.url ?? '',
        reply: (status, headers = {}) => {
          const response: AxiosResponse = {
            data: {},
            status,
            statusText: String(status),
            headers: AxiosHeaders.from(headers),
            config,
          };
          if (status < 400) {
            resolve(response);
            return;
          }
          reject(
            new AxiosError(
              'failed',
              'ERR_BAD_RESPONSE',
              config,
              undefined,
              response,
            ),
          );
        },
      });
    });
  const sleep = jest.fn(() => Promise.resolve());
  const client = new SpotifyApiClient({} as SpotifyTokenService, {
    adapter,
    sleep,
    random: () => 0,
  });
  const get = (url: string, signal?: AbortSignal) => {
    const run = () => client.raw('token', { method: 'GET', url });
    return signal ? runCancellable(signal, run) : run();
  };

  return { pending, sleep, get };
}

describe('Spotify requests of a cancelled generation', () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  beforeEach(() => {
    __resetSpotifyRateLimitForTests();
  });

  it('never sends a request once cancelled', async () => {
    const spotify = heldSpotify();
    const controller = new AbortController();
    controller.abort();

    await expect(spotify.get('/a', controller.signal)).rejects.toThrow(
      GenerationCancelledError,
    );
    expect(spotify.pending).toHaveLength(0);
  });

  it('gives up its turn in the queue without blocking later requests', async () => {
    const spotify = heldSpotify();
    const controller = new AbortController();
    const first = spotify.get('/first');
    const cancelled = spotify.get('/cancelled', controller.signal);
    const third = spotify.get('/third');
    await waitUntil(() => spotify.pending.length === 1, 'the first request');

    controller.abort();
    await expect(cancelled).rejects.toThrow(GenerationCancelledError);
    expect(spotify.pending).toHaveLength(1);
    spotify.pending[0].reply(200);
    await waitUntil(() => spotify.pending.length === 2, 'the third request');
    spotify.pending[1].reply(200);

    await Promise.all([first, third]);
    expect(spotify.pending.map((request) => request.url)).toEqual([
      '/first',
      '/third',
    ]);
  });

  it('does not retry a transient failure that arrives after cancelling', async () => {
    const spotify = heldSpotify();
    const controller = new AbortController();
    const read = spotify.get('/a', controller.signal);
    await waitUntil(() => spotify.pending.length === 1, 'the request');

    controller.abort();
    spotify.pending[0].reply(503);

    await expect(read).rejects.toThrow(GenerationCancelledError);
    expect(spotify.pending).toHaveLength(1);
    expect(spotify.sleep).not.toHaveBeenCalled();
  });

  it('still honours a Retry-After that answers a request already sent', async () => {
    const spotify = heldSpotify();
    const controller = new AbortController();
    const read = spotify.get('/a', controller.signal);
    await waitUntil(() => spotify.pending.length === 1, 'the request');

    controller.abort();
    spotify.pending[0].reply(429, { 'retry-after': '30' });

    await expect(read).rejects.toThrow();
    expect(isSpotifyQuotaBlocked()).toBe(true);
  });

  it('stays open while a request it already sent is in flight', async () => {
    const spotify = heldSpotify();
    const controller = new AbortController();
    const run = runCancellable(controller.signal, () =>
      Promise.all([spotify.get('/sent'), spotify.get('/queued')]),
    );
    const settled = jest.fn();
    void run.catch(settled);
    await waitUntil(() => spotify.pending.length === 1, 'the first request');

    controller.abort();
    await nextTick();
    expect(settled).not.toHaveBeenCalled();

    spotify.pending[0].reply(200);
    await expect(run).rejects.toThrow(GenerationCancelledError);
    expect(spotify.pending).toHaveLength(1);
  });

  it('records no miss for a track it never searched', async () => {
    const spotify = createFakeSpotifyCatalog();
    const controller = new AbortController();
    controller.abort();

    await expect(
      runCancellable(controller.signal, () =>
        spotify.catalog.resolveTrack('Sade', 'Kiss of Life'),
      ),
    ).rejects.toThrow(GenerationCancelledError);

    expect(spotify.calls).toHaveLength(0);
    expect(spotify.getAccessToken).not.toHaveBeenCalled();
    expect(spotify.cacheKeys()).toEqual([]);
  });
});

describe('InFlightRequests cancellation', () => {
  function sharedRead() {
    const inFlight = new InFlightRequests();
    let resolve!: (value: string) => void;
    let readSignal: AbortSignal | undefined;
    const run = jest.fn(() => {
      readSignal = currentCancellationSignal();
      return new Promise<string>((done) => {
        resolve = done;
      });
    });
    const share = (signal?: AbortSignal) =>
      signal
        ? runCancellable(signal, () => inFlight.share('key', run))
        : inFlight.share('key', run);

    return {
      share,
      run,
      resolve: (value: string) => resolve(value),
      isReadCancelled: () => readSignal?.aborted,
    };
  }

  it('keeps reading for the others when the caller that started it cancels', async () => {
    const read = sharedRead();
    const initiator = new AbortController();
    const other = new AbortController();
    const first = read.share(initiator.signal);
    const second = read.share(other.signal);

    initiator.abort();
    await expect(first).rejects.toThrow(GenerationCancelledError);

    expect(read.isReadCancelled()).toBe(false);
    read.resolve('value');
    await expect(second).resolves.toBe('value');
    expect(read.run).toHaveBeenCalledTimes(1);
  });

  it('keeps the last caller open until the read it abandoned settles', async () => {
    const read = sharedRead();
    const one = new AbortController();
    const two = new AbortController();
    const first = read.share(one.signal);
    const second = read.share(two.signal);
    const lastSettled = jest.fn();
    void second.catch(lastSettled);

    one.abort();
    await expect(first).rejects.toThrow(GenerationCancelledError);
    two.abort();
    await nextTick();

    expect(read.isReadCancelled()).toBe(true);
    expect(lastSettled).not.toHaveBeenCalled();
    read.resolve('value');
    await expect(second).rejects.toThrow(GenerationCancelledError);
  });

  it('never cancels a read a caller without cancellation is waiting for', async () => {
    const read = sharedRead();
    const controller = new AbortController();
    const cancellable = read.share(controller.signal);
    const plain = read.share();

    controller.abort();
    await expect(cancellable).rejects.toThrow(GenerationCancelledError);

    expect(read.isReadCancelled()).toBe(false);
    read.resolve('value');
    await expect(plain).resolves.toBe('value');
  });
});
