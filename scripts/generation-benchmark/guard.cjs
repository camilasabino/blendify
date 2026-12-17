'use strict';

const HARD_CAPS = Object.freeze({ spotify: 175, lastfm: 40 });
const MAX_SERVER_ERRORS = 2;
const LASTFM_RATE_LIMIT_ERROR = 29;

const PROVIDER_BY_HOST = {
  'api.spotify.com': 'spotify',
  'accounts.spotify.com': 'spotify',
  'ws.audioscrobbler.com': 'lastfm',
};

class BenchmarkStoppedError extends Error {
  constructor(reason) {
    super(`benchmark stopped: ${reason}`);
    this.code = 'BENCHMARK_STOPPED';
  }
}

function resolveUrl(config) {
  const path = config.url ?? '';
  if (/^https?:\/\//i.test(path)) {
    return new URL(path);
  }
  const base = (config.baseURL ?? '').replace(/\/+$/, '');
  return new URL(path ? `${base}/${path.replace(/^\/+/, '')}` : base);
}

function operationOf(provider, url, params) {
  if (provider === 'lastfm') {
    return String(params?.method ?? 'unknown');
  }
  if (url.hostname === 'accounts.spotify.com') {
    return 'token';
  }
  if (url.pathname === '/v1/search') {
    if (params?.type === 'artist') {
      return 'search:artist';
    }
    return String(params?.q ?? '').startsWith('track:')
      ? 'search:track-match'
      : 'search:track-by-artist';
  }
  if (/^\/v1\/artists\/[^/]+$/.test(url.pathname)) {
    return 'get:artist';
  }
  if (/^\/v1\/tracks\/[^/]+$/.test(url.pathname)) {
    return 'get:track';
  }
  return 'other';
}

// Axios parses JSON in transformResponse, after the adapter: here the body is raw.
function errorCodeOf(body) {
  if (typeof body !== 'string') {
    return body?.error;
  }
  try {
    return JSON.parse(body)?.error;
  } catch {
    return undefined;
  }
}

function createGuard({ transport, caps = {} }) {
  const limits = {
    spotify: Math.min(caps.spotify ?? HARD_CAPS.spotify, HARD_CAPS.spotify),
    lastfm: Math.min(caps.lastfm ?? HARD_CAPS.lastfm, HARD_CAPS.lastfm),
  };
  const used = { spotify: 0, lastfm: 0 };
  const calls = [];
  let serverErrors = 0;
  let stopReason = null;
  let scope = null;
  let signalStop;
  const stopped = new Promise((resolve) => {
    signalStop = resolve;
  });

  function stop(reason) {
    if (stopReason === null) {
      stopReason = reason;
      signalStop(reason);
    }
  }

  function observe(provider, status, body) {
    if (status === 429) {
      stop(`${provider}_429`);
    } else if (
      provider === 'lastfm' &&
      errorCodeOf(body) === LASTFM_RATE_LIMIT_ERROR
    ) {
      stop('lastfm_rate_limited');
    } else if (typeof status === 'number' && status >= 500) {
      serverErrors += 1;
      if (serverErrors >= MAX_SERVER_ERRORS) {
        stop('server_errors');
      }
    }
  }

  async function adapter(config) {
    const url = resolveUrl(config);
    const provider = PROVIDER_BY_HOST[url.hostname];
    if (!provider) {
      stop('unexpected_host');
      throw new BenchmarkStoppedError('unexpected_host');
    }
    if (stopReason !== null) {
      throw new BenchmarkStoppedError(stopReason);
    }
    if (used[provider] >= limits[provider]) {
      stop(`${provider}_cap`);
      throw new BenchmarkStoppedError(stopReason);
    }

    used[provider] += 1;
    const call = {
      scope,
      provider,
      operation: operationOf(provider, url, config.params),
      startMs: performance.now(),
      endMs: null,
      status: null,
    };
    calls.push(call);

    try {
      // A followed redirect would be a second request that this count misses.
      const response = await transport({ ...config, maxRedirects: 0 });
      call.status = response.status;
      observe(provider, response.status, response.data);
      return response;
    } catch (error) {
      call.status = error.response?.status ?? String(error.code ?? 'ERROR');
      observe(provider, error.response?.status, error.response?.data);
      throw error;
    } finally {
      call.endMs = performance.now();
      if (used[provider] >= limits[provider]) {
        stop(`${provider}_cap`);
      }
    }
  }

  return {
    adapter,
    stop,
    stopped,
    limits,
    calls,
    used: () => ({ ...used }),
    stopReason: () => stopReason,
    setScope: (next) => {
      scope = next;
    },
  };
}

module.exports = { HARD_CAPS, createGuard };
