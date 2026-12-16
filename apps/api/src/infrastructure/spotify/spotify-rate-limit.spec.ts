import axios, { type AxiosError, type AxiosInstance } from 'axios';
import {
  __resetSpotifyRateLimitForTests,
  attachSpotifyRateLimit,
  getSpotifyQuotaReason,
  getSpotifyQuotaRetryAfterSeconds,
  isSpotifyQuotaBlocked,
  readSpotifyWait,
  type SpotifyWait,
} from './spotify-rate-limit';

describe('spotify-rate-limit fail-fast', () => {
  beforeEach(() => {
    __resetSpotifyRateLimitForTests();
  });

  it('blocks subsequent requests for the full Retry-After window', async () => {
    const api = axios.create({ baseURL: 'https://example.test' });
    attachSpotifyRateLimit(api);

    // Simulate a 429 response through the interceptor by invoking the
    // response error handler via a rejected adapter-style call.
    api.defaults.adapter = async (config) => {
      if (isSpotifyQuotaBlocked()) {
        throw Object.assign(new Error('should not probe'), { config });
      }
      const error = new axios.AxiosError(
        'Too many requests',
        'ERR_BAD_RESPONSE',
        config,
        undefined,
        {
          status: 429,
          statusText: 'Too Many Requests',
          data: { error: { reason: 'QUOTA_EXCEEDED', message: 'quota' } },
          headers: { 'retry-after': '120' },
          config,
        },
      );
      return Promise.reject(error);
    };

    await expect(api.get('/v1/search')).rejects.toBeTruthy();
    expect(isSpotifyQuotaBlocked()).toBe(true);
    expect(getSpotifyQuotaRetryAfterSeconds()).toBeGreaterThan(100);

    // Second call must fail fast without hitting the adapter probe path.
    let adapterHits = 0;
    api.defaults.adapter = (config) => {
      adapterHits += 1;
      return Promise.resolve({
        data: {},
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      });
    };

    await expect(api.get('/v1/search')).rejects.toMatchObject({
      response: { status: 429 },
    });
    expect(adapterHits).toBe(0);
  });
});

describe('spotify-rate-limit cooldown window', () => {
  type Reply = {
    status: number;
    headers?: Record<string, string>;
    reason?: string;
  };

  let api: AxiosInstance;
  let replies: Reply[];
  let sentAt: number[];
  let latencyMs: number;
  let startedAt: number;

  beforeEach(() => {
    jest.useFakeTimers();
    __resetSpotifyRateLimitForTests();
    replies = [];
    sentAt = [];
    latencyMs = 0;
    startedAt = Date.now();
    api = axios.create({
      baseURL: 'https://example.test',
      adapter: async (config) => {
        sentAt.push(Date.now() - startedAt);
        const reply = replies.shift() ?? { status: 200 };
        if (latencyMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, latencyMs));
        }
        const response = {
          status: reply.status,
          statusText: String(reply.status),
          headers: reply.headers ?? {},
          data: reply.reason ? { error: { reason: reply.reason } } : {},
          config,
        };
        if (reply.status >= 400) {
          throw new axios.AxiosError(
            'request failed',
            'ERR_BAD_RESPONSE',
            config,
            undefined,
            response,
          );
        }
        return response;
      },
    });
    attachSpotifyRateLimit(api);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  type Outcome = number | { wait: SpotifyWait };

  function send(): Promise<Outcome> {
    return api.get('/search').then(
      (response) => response.status,
      (error: AxiosError) => ({ wait: readSpotifyWait(error) }),
    );
  }

  async function requestAt(elapsedMs: number): Promise<Outcome> {
    await jest.advanceTimersByTimeAsync(startedAt + elapsedMs - Date.now());
    const outcome = send();
    await jest.advanceTimersByTimeAsync(0);
    return outcome;
  }

  function rateLimited(retryAfterSeconds?: number): Reply {
    return {
      status: 429,
      headers:
        retryAfterSeconds === undefined
          ? {}
          : { 'retry-after': String(retryAfterSeconds) },
    };
  }

  it('lifts the block exactly when a short Retry-After expires', async () => {
    replies.push(rateLimited(5));
    await requestAt(0);

    await expect(requestAt(4_999)).resolves.toEqual({
      wait: { seconds: 1, source: 'spotify' },
    });
    expect(sentAt).toEqual([0]);

    await expect(requestAt(5_000)).resolves.toBe(200);
    expect(sentAt).toEqual([0, 5_000]);
  });

  it('does not move the deadline when a local request is rejected', async () => {
    replies.push(rateLimited(5));
    await requestAt(0);

    await expect(requestAt(100)).resolves.toEqual({
      wait: { seconds: 5, source: 'spotify' },
    });
    await expect(requestAt(3_100)).resolves.toEqual({
      wait: { seconds: 2, source: 'spotify' },
    });
    expect(getSpotifyQuotaRetryAfterSeconds()).toBe(2);
    expect(sentAt).toEqual([0]);
  });

  it.each([250, 1_000, 7_000, 12_000])(
    'recovers under continuous traffic, one request every %i ms',
    async (everyMs) => {
      replies.push(rateLimited(5));
      await requestAt(0);

      let at = everyMs;
      let outcome = await requestAt(at);
      while (outcome !== 200 && at < 120_000) {
        at += everyMs;
        outcome = await requestAt(at);
      }

      expect(at).toBe(Math.ceil(5_000 / everyMs) * everyMs);
      expect(sentAt).toEqual([0, at]);
    },
  );

  it('sends nothing during a long Retry-After, however much traffic arrives', async () => {
    replies.push(rateLimited(120));
    await requestAt(0);

    for (let at = 500; at < 120_000; at += 500) {
      await requestAt(at);
    }
    expect(sentAt).toEqual([0]);

    await expect(requestAt(120_000)).resolves.toBe(200);
  });

  it('keeps the default wait and its source when Spotify sends no Retry-After', async () => {
    replies.push(rateLimited());
    await requestAt(0);

    for (let at = 1_000; at < 20_000; at += 1_000) {
      await expect(requestAt(at)).resolves.toEqual({
        wait: { seconds: (20_000 - at) / 1000, source: 'melofuse' },
      });
    }
    expect(sentAt).toEqual([0]);

    await expect(requestAt(20_000)).resolves.toBe(200);
  });

  it('keeps the reason Spotify gave while rejecting locally', async () => {
    replies.push({ ...rateLimited(30), reason: 'QUOTA_EXCEEDED' });
    await requestAt(0);

    await requestAt(10_000);
    expect(getSpotifyQuotaReason()).toBe('QUOTA_EXCEEDED');
  });

  it('starts a new window from a new Spotify 429 after recovering', async () => {
    replies.push(rateLimited(5), rateLimited(9));
    await requestAt(0);
    await requestAt(5_000);

    await expect(requestAt(13_999)).resolves.toEqual({
      wait: { seconds: 1, source: 'spotify' },
    });
    await expect(requestAt(14_000)).resolves.toBe(200);
    expect(sentAt).toEqual([0, 5_000, 14_000]);
  });

  it.each([1, 5])(
    'rejects a request that was queued behind a 429 with Retry-After %i',
    async (retryAfterSeconds) => {
      latencyMs = 200;
      replies.push(rateLimited(retryAfterSeconds));

      const first = send();
      await jest.advanceTimersByTimeAsync(50);
      const queued = send();
      await jest.advanceTimersByTimeAsync(5_000);

      await first;
      await expect(queued).resolves.toEqual({
        wait: { seconds: retryAfterSeconds, source: 'spotify' },
      });
      expect(sentAt).toEqual([0]);
    },
  );

  it('keeps the 400 ms gap between consecutive requests', async () => {
    const all = Promise.all([send(), send(), send()]);
    await jest.advanceTimersByTimeAsync(5_000);

    await expect(all).resolves.toEqual([200, 200, 200]);
    expect(sentAt).toEqual([0, 400, 800]);
  });
});
