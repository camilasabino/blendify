'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadApi, requireFromApi } = require('./build.cjs');
const { createGuard } = require('./guard.cjs');
const { SCENARIOS } = require('./scenarios.cjs');

const METRICS_EVENT = 'generation.metrics';
const SAFE_CODE = /^[A-Z][A-Z0-9_]{0,63}$/;

function safeCode(error) {
  const code = error?.code;
  return typeof code === 'string' && SAFE_CODE.test(code) ? code : 'UNKNOWN';
}

function configFrom(env) {
  return {
    get: (key) => env[key],
    getOrThrow: (key) => {
      if (!env[key]) {
        throw Object.assign(new Error(`${key} is not set`), {
          code: 'MISSING_ENV',
        });
      }
      return env[key];
    },
  };
}

// Product log lines can carry provider content, so only the metrics line is kept.
function captureMetricsOnly() {
  const lines = [];
  const keep = (message) => {
    if (typeof message === 'string' && message.includes(METRICS_EVENT)) {
      lines.push(JSON.parse(message));
    }
  };
  const drop = () => {};
  requireFromApi('@nestjs/common').Logger.overrideLogger({
    log: keep,
    error: drop,
    warn: drop,
    debug: drop,
    verbose: drop,
    fatal: drop,
  });
  return lines;
}

function scenarioCache() {
  const entries = new Map();
  return {
    getJson: async (key) =>
      entries.has(key) ? JSON.parse(entries.get(key)) : null,
    setJson: async (key, value) => {
      entries.set(key, JSON.stringify(value));
    },
  };
}

/** A fresh object graph per scenario: empty cache, no database. */
function composeApp(env, appTokens, matching, createLastFmBudget) {
  const { RedisCacheService } = loadApi(
    'infrastructure/cache/redis-cache.service',
  );
  const { LastFmClient } = loadApi('infrastructure/lastfm/lastfm.client');
  const { SpotifyMusicProvider } = loadApi(
    'infrastructure/spotify/spotify-music.provider',
  );
  const { SpotifyQuotaService } = loadApi(
    'infrastructure/spotify/spotify-quota.service',
  );
  const { GenreTrackCatalogService } = loadApi(
    'application/services/genre-track-catalog.service',
  );
  const useCase = (name, symbol) =>
    loadApi(`application/use-cases/${name}`)[symbol];

  const config = configFrom(env);
  const cache = new RedisCacheService({ readyClient: () => null }, 'memory');
  const lastfm = new LastFmClient(
    config,
    scenarioCache(),
    createLastFmBudget(),
  );
  const provider = new SpotifyMusicProvider(null, appTokens, config, cache);
  const quota = new SpotifyQuotaService();

  const catalogs = {
    forMarket: (market) => {
      const catalog = provider.forMarket(market);
      const resolveTrack = catalog.resolveTrack.bind(catalog);
      catalog.resolveTrack = async (...args) => {
        matching.attempted += 1;
        const track = await resolveTrack(...args);
        matching.matched += track ? 1 : 0;
        return track;
      };
      return catalog;
    },
  };

  const artistMix = new (useCase(
    'generate-artist-mix.use-case',
    'GenerateArtistMixUseCase',
  ))(catalogs, quota, lastfm);
  const genreMix = new (useCase(
    'generate-genre-mix.use-case',
    'GenerateGenreMixUseCase',
  ))(catalogs, new GenreTrackCatalogService(lastfm, quota));
  const discover = new (useCase(
    'generate-discover-playlist.use-case',
    'GenerateDiscoverPlaylistUseCase',
  ))(artistMix, lastfm, catalogs, quota);
  const generate = new (useCase(
    'generate-playlist.use-case',
    'GeneratePlaylistUseCase',
  ))(artistMix, genreMix, discover);

  return { generate, referenceCatalog: provider.forMarket() };
}

function parseRequest(raw) {
  const contracts = requireFromApi('@melofuse/contracts');
  const schema = raw.kind.startsWith('discover_')
    ? contracts.GenerateDiscoverRequestSchema
    : contracts.GenerateMixRequestSchema;
  return schema.parse(raw);
}

/** Reported parameters: seed ids and names are deliberately left out. */
function describeRequest(request) {
  const {
    kind,
    popularity,
    orderMode,
    filters,
    tracksPerSeed,
    targetTrackCount,
  } = request;
  return {
    kind,
    popularity,
    orderMode,
    filters,
    tracksPerSeed,
    targetTrackCount,
  };
}

function percentile(sorted, p) {
  if (sorted.length === 0) {
    return null;
  }
  return Math.round(sorted[Math.ceil((p / 100) * sorted.length) - 1]);
}

function busyMs(calls) {
  const spans = calls
    .map((call) => [call.startMs, call.endMs ?? call.startMs])
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let end = -Infinity;
  for (const [start, stop] of spans) {
    total += Math.max(0, stop - Math.max(start, end));
    end = Math.max(end, stop);
  }
  return Math.round(total);
}

function summarizeProvider(calls, productCounters) {
  const sorted = calls
    .filter((call) => call.endMs !== null)
    .map((call) => call.endMs - call.startMs)
    .sort((a, b) => a - b);
  const operations = {};
  const errors = {};
  for (const call of calls) {
    const op = (operations[call.operation] ??= { requests: 0, networkMs: 0 });
    op.requests += 1;
    op.networkMs += Math.round((call.endMs ?? call.startMs) - call.startMs);
    if (typeof call.status !== 'number' || call.status >= 400) {
      const key = String(call.status ?? 'in_flight');
      errors[key] = (errors[key] ?? 0) + 1;
    }
  }
  return {
    requests: calls.length,
    p50Ms: percentile(sorted, 50),
    p90Ms: percentile(sorted, 90),
    maxMs: percentile(sorted, 100),
    networkBusyMs: busyMs(calls),
    operations,
    httpErrors: errors,
    cacheHits: productCounters?.cacheHits ?? null,
    cacheMisses: productCounters?.cacheMisses ?? null,
    retries: productCounters?.retries ?? null,
    productRequests: productCounters?.requests ?? null,
    productErrors: productCounters?.errors ?? null,
  };
}

async function runScenario({
  scenario,
  env,
  guard,
  appTokens,
  metricsLines,
  createLastFmBudget,
}) {
  const matching = { attempted: 0, matched: 0 };
  const result = {
    id: scenario.id,
    startedAt: new Date().toISOString(),
    outcome: 'not_completed',
    requestedTracks: scenario.requestedTracks,
    obtainedTracks: null,
  };

  guard.setScope(`${scenario.id}:reference`);
  let request;
  try {
    const { referenceCatalog } = composeApp(
      env,
      appTokens,
      matching,
      createLastFmBudget,
    );
    await appTokens.getAccessToken();
    request = parseRequest(await scenario.request(referenceCatalog));
  } catch (error) {
    result.outcome = 'reference_failed';
    result.errorCode = safeCode(error);
    result.referenceRequests = countFor(guard, `${scenario.id}:reference`);
    return result;
  }
  result.referenceRequests = countFor(guard, `${scenario.id}:reference`);
  result.request = describeRequest(request);

  const { generate } = composeApp(env, appTokens, matching, createLastFmBudget);
  const scope = `${scenario.id}:generation`;
  guard.setScope(scope);
  metricsLines.length = 0;
  const startedAt = performance.now();
  const generation = generate.execute(request).then(
    (playlist) => ({ outcome: 'success', tracks: playlist.tracks.length }),
    (error) => ({ outcome: 'failure', errorCode: safeCode(error) }),
  );
  const settled = await Promise.race([
    generation,
    guard.stopped.then(() => ({ outcome: 'interrupted' })),
  ]);
  const wallMs = Math.round(performance.now() - startedAt);

  const calls = guard.calls.filter((call) => call.scope === scope);
  const product = metricsLines[0];
  const networkBusyMs = busyMs(calls);
  return {
    ...result,
    outcome: guard.stopReason() ? 'interrupted' : settled.outcome,
    errorCode: settled.errorCode,
    obtainedTracks: settled.tracks ?? null,
    wallMs,
    networkBusyMs,
    nonNetworkMs: Math.max(0, wallMs - networkBusyMs),
    trackResolution: {
      ...matching,
      matchRate: matching.attempted
        ? Number((matching.matched / matching.attempted).toFixed(3))
        : null,
    },
    providers: Object.fromEntries(
      ['spotify', 'lastfm'].map((provider) => [
        provider,
        summarizeProvider(
          calls.filter((call) => call.provider === provider),
          product?.[provider],
        ),
      ]),
    ),
  };
}

function countFor(guard, scope) {
  const counts = { spotify: 0, lastfm: 0 };
  for (const call of guard.calls) {
    if (call.scope === scope) {
      counts[call.provider] += 1;
    }
  }
  return counts;
}

/** `createLastFmBudget` has no default: only `live.cjs` reaches real providers. */
async function runBenchmark({
  env,
  transport,
  createLastFmBudget,
  outFile,
  meta,
  caps,
  pauseMs,
  scenarios = SCENARIOS,
  log = () => {},
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  if (typeof createLastFmBudget !== 'function') {
    throw new TypeError('createLastFmBudget is required');
  }
  const guard = createGuard({ transport, caps });
  const axios = requireFromApi('axios');
  const previousAdapter = axios.defaults.adapter;
  axios.defaults.adapter = guard.adapter;

  const metricsLines = captureMetricsOnly();
  loadApi(
    'infrastructure/spotify/spotify-rate-limit',
  ).__resetSpotifyRateLimitForTests();
  const { SpotifyAppTokenProvider } = loadApi(
    'infrastructure/spotify/spotify-app-token.provider',
  );
  const appTokens = new SpotifyAppTokenProvider(configFrom(env));

  const report = {
    meta: {
      ...meta,
      market: env.SPOTIFY_CATALOG_MARKET ?? null,
      caps: guard.limits,
      pauseMs,
      cache: 'in-memory, new per scenario',
    },
    stopReason: null,
    totals: null,
    scenarios: [],
  };
  const persist = () => {
    report.stopReason = guard.stopReason();
    report.totals = guard.used();
    if (outFile) {
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
    }
  };

  try {
    for (const [index, scenario] of scenarios.entries()) {
      if (index > 0) {
        log(`waiting ${pauseMs / 1000}s`);
        await sleep(pauseMs);
      }
      log(`${scenario.id}: started`);
      const result = await runScenario({
        scenario,
        env,
        guard,
        appTokens,
        metricsLines,
        createLastFmBudget,
      });
      report.scenarios.push(result);
      persist();
      const used = guard.used();
      log(
        `${scenario.id}: ${result.outcome} | total spotify ${used.spotify}, lastfm ${used.lastfm}`,
      );
      if (guard.stopReason()) {
        log(`stopped: ${guard.stopReason()}`);
        break;
      }
      if (
        result.outcome === 'reference_failed' ||
        (index === 0 && result.outcome !== 'success')
      ) {
        guard.stop(index === 0 ? 'canary_failed' : 'reference_failed');
        log(`stopped: ${guard.stopReason()}`);
        break;
      }
    }
  } finally {
    // Lets the client report a provider refusal to the budget before it closes.
    await new Promise((resolve) => setImmediate(resolve));
    persist();
    axios.defaults.adapter = previousAdapter;
  }
  return { report, guard };
}

module.exports = { runBenchmark };
