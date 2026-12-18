'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { after, before, beforeEach, describe, it } = require('node:test');
const {
  buildApi,
  loadApi,
  removeBuild,
  requireFromApi,
} = require('./build.cjs');
const { runBenchmark } = require('./benchmark.cjs');
const { runLiveBenchmark } = require('./live.cjs');
const { HARD_CAPS, createGuard } = require('./guard.cjs');
const { SCENARIOS } = require('./scenarios.cjs');

const SECRETS = {
  SPOTIFY_CLIENT_ID: 'SECRET_CLIENT_ID_SENTINEL',
  SPOTIFY_CLIENT_SECRET: 'SECRET_CLIENT_SECRET_SENTINEL',
  LASTFM_API_KEY: 'SECRET_LASTFM_SENTINEL',
};
const env = { ...SECRETS, SPOTIFY_CATALOG_MARKET: 'AR' };
const TOKEN = 'SECRET_TOKEN_SENTINEL';
const CONTENT = 'CONTENT_SENTINEL';

const id = (n) => String(n).padStart(22, '0');
const artistIds = new Map();
const artistId = (name) => {
  if (!artistIds.has(name)) {
    artistIds.set(name, id(artistIds.size + 1));
  }
  return artistIds.get(name);
};
const track = (name, artist, n) => ({
  id: id(n),
  name,
  uri: `spotify:track:${id(n)}`,
  duration_ms: 180_000,
  artists: [{ id: artistId(artist), name: artist }],
  album: { name: CONTENT, images: [], release_date: '2000-01-01' },
});
const chart = (count) =>
  Array.from({ length: count }, (_, i) => ({
    name: `${CONTENT} song ${i}`,
    artist: { name: `${CONTENT} artist ${i}` },
    playcount: String(10_000 - i),
    match: '0.5',
  }));

function lastfmBody(method) {
  switch (method.toLowerCase()) {
    case 'track.getsimilar':
      return { similartracks: { track: chart(100) } };
    case 'artist.getsimilar':
      return {
        similarartists: {
          artist: Array.from({ length: 40 }, (_, i) => ({
            name: `${CONTENT} artist ${i}`,
            match: '0.9',
          })),
        },
      };
    case 'artist.gettoptracks':
      return { toptracks: { track: chart(50) } };
    case 'tag.gettoptracks':
      return { tracks: { track: chart(100) } };
    case 'tag.gettopartists':
      return { topartists: { artist: [{ name: `${CONTENT} artist` }] } };
    default:
      return {};
  }
}

let serial = 1000;
function spotifyBody(url, params) {
  if (url.includes('/api/token')) {
    return { access_token: TOKEN, token_type: 'Bearer', expires_in: 3600 };
  }
  if (url.startsWith('/artists/')) {
    return { id: url.split('/')[2], name: 'Radiohead' };
  }
  if (params.type === 'artist') {
    return { artists: { items: [{ id: artistId(params.q), name: params.q }] } };
  }
  const match = /^track:"(.*)" artist:"(.*)"$/.exec(params.q);
  const [title, artist] = match ? [match[1], match[2]] : [CONTENT, CONTENT];
  return { tracks: { items: [track(title, artist, (serial += 1))] } };
}

function fakeTransport(behave = () => undefined) {
  const { AxiosError } = requireFromApi('axios');
  const seen = [];
  const transport = async (config) => {
    const lastfm = String(config.baseURL).includes('audioscrobbler');
    const provider = lastfm ? 'lastfm' : 'spotify';
    seen.push(provider);
    const override = behave({
      provider,
      n: seen.filter((p) => p === provider).length,
      config,
    });
    const status = override?.status ?? 200;
    const response = {
      config,
      status,
      statusText: String(status),
      headers: override?.headers ?? {},
      // Axios adapters return the raw body; JSON is parsed after them.
      data: JSON.stringify(
        override?.data ??
          (lastfm
            ? lastfmBody(config.params.method)
            : spotifyBody(config.url, config.params ?? {})),
      ),
    };
    if (status >= 400) {
      throw new AxiosError(
        'fake failure',
        'ERR_BAD_RESPONSE',
        config,
        null,
        response,
      );
    }
    return response;
  };
  return { transport, seen, count: (p) => seen.filter((x) => x === p).length };
}

const settle = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Simulated providers only: a single-process budget that shares nothing.
function simulatedBudget() {
  const { MemoryLastFmBudgetStore } = loadApi(
    'infrastructure/lastfm/lastfm-budget.memory-store',
  );
  const { LastFmRequestBudget } = loadApi(
    'infrastructure/lastfm/lastfm-request-budget',
  );
  return new LastFmRequestBudget(null, {
    store: new MemoryLastFmBudgetStore(() => Date.now()),
  });
}

const run = (fake, extra = {}) =>
  runBenchmark({
    env,
    transport: fake.transport,
    createLastFmBudget: simulatedBudget,
    pauseMs: 0,
    meta: {},
    ...extra,
  });

describe('guard', () => {
  const config = (host, extra = {}) => ({
    baseURL: `https://${host}`,
    url: '/',
    ...extra,
  });
  const ok = async () => ({ status: 200, data: {} });

  for (const [provider, host] of [
    ['spotify', 'api.spotify.com'],
    ['lastfm', 'ws.audioscrobbler.com'],
  ]) {
    it(`never lets request ${HARD_CAPS[provider] + 1} to ${provider} out, even if asked for more`, async () => {
      let sent = 0;
      const guard = createGuard({
        caps: { [provider]: 10_000 },
        transport: async () => {
          sent += 1;
          return ok();
        },
      });
      for (let i = 0; i < HARD_CAPS[provider] + 25; i += 1) {
        await guard.adapter(config(host)).catch(() => undefined);
      }
      assert.equal(sent, HARD_CAPS[provider]);
      assert.equal(guard.stopReason(), `${provider}_cap`);
    });
  }

  it('holds the cap under concurrent dispatch', async () => {
    let sent = 0;
    const guard = createGuard({
      transport: async () => {
        sent += 1;
        await settle(5);
        return ok();
      },
    });
    await Promise.allSettled(
      Array.from({ length: 120 }, () =>
        guard.adapter(config('ws.audioscrobbler.com')),
      ),
    );
    assert.equal(sent, 40);
  });

  it('counts the token endpoint as Spotify', async () => {
    const guard = createGuard({ transport: ok });
    await guard.adapter(config('accounts.spotify.com'));
    assert.deepEqual(guard.used(), { spotify: 1, lastfm: 0 });
  });

  for (const host of [
    '127.0.0.1:8000',
    'api.anthropic.com',
    'api.openai.com',
    'soundiiz.com',
  ]) {
    it(`denies ${host}`, async () => {
      let sent = 0;
      const guard = createGuard({
        transport: async () => {
          sent += 1;
          return ok();
        },
      });
      await assert.rejects(guard.adapter(config(host)));
      assert.equal(sent, 0);
      assert.equal(guard.stopReason(), 'unexpected_host');
    });
  }
});

describe('guard behind the real axios http adapter, loopback server', () => {
  let server;
  let reply;
  let received;

  before(async () => {
    server = http.createServer((request, response) => {
      received += 1;
      response.writeHead(reply.status, { 'content-type': reply.type });
      response.end(reply.body);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  });
  after(() => {
    server.closeAllConnections();
    server.close();
  });

  function setup(status, body, type = 'application/json') {
    received = 0;
    reply = { status, body, type };
    const axios = requireFromApi('axios');
    const send = axios.getAdapter('http');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const guard = createGuard({
      // The url must be replaced: axios ignores baseURL when url is absolute.
      transport: (config) =>
        send({ ...config, baseURL: undefined, url: origin, proxy: false }),
    });
    const client = axios.create({ adapter: guard.adapter });
    return {
      guard,
      lastfm: () => client.get('https://ws.audioscrobbler.com/2.0/'),
      spotify: () => client.get('https://api.spotify.com/v1/search'),
    };
  }

  const rateLimited = JSON.stringify({
    error: 29,
    message: 'Rate Limit Exceeded',
  });

  for (const status of [200, 400, 503]) {
    it(`stops on the first error 29 delivered with HTTP ${status}`, async () => {
      const { guard, lastfm } = setup(status, rateLimited);
      await lastfm().catch(() => undefined);

      assert.equal(received, 1);
      assert.equal(guard.stopReason(), 'lastfm_rate_limited');
    });
  }

  it('sends nothing to either provider after error 29', async () => {
    const { guard, lastfm, spotify } = setup(200, rateLimited);
    await lastfm();

    await assert.rejects(lastfm(), { code: 'BENCHMARK_STOPPED' });
    await assert.rejects(spotify(), { code: 'BENCHMARK_STOPPED' });
    assert.equal(received, 1);
    assert.deepEqual(guard.used(), { spotify: 0, lastfm: 1 });
  });

  it('leaves the body for axios to parse', async () => {
    const { lastfm } = setup(200, rateLimited);
    const response = await lastfm();

    assert.deepEqual(response.data, JSON.parse(rateLimited));
  });

  for (const [name, body, type] of [
    ['another error code', JSON.stringify({ error: 6 }), 'application/json'],
    ['29 outside the error field', '{"playcount":29}', 'application/json'],
    ['a body that is not JSON', '<html>error 29</html>', 'text/html'],
    ['an empty body', '', 'text/plain'],
    ['a null body', 'null', 'application/json'],
  ]) {
    it(`does not stop on ${name}`, async () => {
      const { guard, lastfm } = setup(200, body, type);
      await lastfm();

      assert.equal(guard.stopReason(), null);
    });
  }

  it('does not read error 29 from a Spotify body', async () => {
    const { guard, spotify } = setup(200, rateLimited);
    await spotify();

    assert.equal(guard.stopReason(), null);
  });
});

describe('full harness on the real product code, simulated providers', () => {
  before(buildApi);
  after(removeBuild);

  it('sends nothing without an explicit Last.fm budget', async () => {
    const fake = fakeTransport();

    await assert.rejects(run(fake, { createLastFmBudget: undefined }), {
      name: 'TypeError',
    });
    assert.deepEqual(fake.seen, []);
  });

  for (const [name, redisUrl] of [
    ['REDIS_URL is missing', undefined],
    ['Redis cannot be reached', 'redis://127.0.0.1:1'],
  ]) {
    it(`sends nothing to a real provider when ${name}`, async () => {
      const fake = fakeTransport();

      await assert.rejects(
        runLiveBenchmark({
          env: { ...env, REDIS_URL: redisUrl },
          transport: fake.transport,
          createLastFmBudget: simulatedBudget,
          pauseMs: 0,
          meta: {},
        }),
        { code: 'SHARED_BUDGET_UNAVAILABLE' },
      );
      assert.deepEqual(fake.seen, []);
    });
  }

  it('completes the four scenarios in order, pausing between them', async () => {
    const fake = fakeTransport();
    const pauses = [];
    const { report } = await run(fake, {
      pauseMs: 60_000,
      sleep: async (ms) => void pauses.push(ms),
    });

    assert.equal(report.stopReason, null);
    assert.deepEqual(
      report.scenarios.map((s) => s.id),
      SCENARIOS.map((s) => s.id),
    );
    assert.deepEqual(
      report.scenarios.map((s) => s.outcome),
      Array(4).fill('success'),
    );
    assert.deepEqual(pauses, [60_000, 60_000, 60_000]);
    assert.equal(report.totals.spotify, fake.count('spotify'));
    assert.equal(report.totals.lastfm, fake.count('lastfm'));
    for (const scenario of report.scenarios) {
      const { spotify, lastfm } = scenario.providers;
      assert.equal(spotify.requests, spotify.productRequests, scenario.id);
      assert.equal(lastfm.requests, lastfm.productRequests ?? 0, scenario.id);
    }
  });

  it('stops on the first Spotify 429 and sends nothing afterwards', async () => {
    const fake = fakeTransport(({ provider, n }) =>
      provider === 'spotify' && n === 5
        ? { status: 429, headers: { 'retry-after': '1' }, data: {} }
        : undefined,
    );
    const { report } = await run(fake);
    await settle(1_500);

    assert.equal(report.stopReason, 'spotify_429');
    assert.equal(fake.count('spotify'), 5);
    assert.equal(report.scenarios.length, 1);
    assert.equal(report.scenarios[0].outcome, 'interrupted');
  });

  it('stops on a 429 from the token endpoint', async () => {
    const fake = fakeTransport(({ config }) =>
      config.url === '/api/token' ? { status: 429, data: {} } : undefined,
    );
    const { report } = await run(fake);

    assert.equal(report.stopReason, 'spotify_429');
    assert.deepEqual(fake.seen, ['spotify']);
  });

  it('stops on the first Last.fm 429', async () => {
    const fake = fakeTransport(({ provider }) =>
      provider === 'lastfm' ? { status: 429, data: {} } : undefined,
    );
    const { report } = await run(fake);

    assert.equal(report.stopReason, 'lastfm_429');
    assert.equal(fake.count('lastfm'), 1);
  });

  it('stops on Last.fm error 29, its rate limit inside a 200', async () => {
    let sentBefore = null;
    const fake = fakeTransport(({ provider }) => {
      if (provider !== 'lastfm') {
        return undefined;
      }
      sentBefore ??= fake.seen.length;
      return { data: { error: 29 } };
    });
    const { report } = await run(fake);
    await settle(1_500);

    assert.equal(report.stopReason, 'lastfm_rate_limited');
    assert.equal(fake.count('lastfm'), 1);
    assert.equal(fake.seen.length, sentBefore);
    assert.equal(report.scenarios.length, 1);
    assert.equal(report.scenarios[0].outcome, 'interrupted');
  });

  it('survives one 5xx and counts its retry against the budget', async () => {
    const fake = fakeTransport(({ provider, n }) =>
      provider === 'lastfm' && n === 1 ? { status: 503, data: {} } : undefined,
    );
    const { report } = await run(fake, { scenarios: SCENARIOS.slice(0, 1) });

    assert.equal(report.stopReason, null);
    const { lastfm } = report.scenarios[0].providers;
    assert.equal(lastfm.retries, 1);
    assert.equal(lastfm.requests, fake.count('lastfm'));
    assert.deepEqual(lastfm.httpErrors, { 503: 1 });
  });

  it('stops on the second 5xx', async () => {
    const fake = fakeTransport(({ provider }) =>
      provider === 'lastfm' ? { status: 502, data: {} } : undefined,
    );
    const { report } = await run(fake);
    await settle(500);

    assert.equal(report.stopReason, 'server_errors');
    assert.equal(fake.count('lastfm'), 2);
    assert.equal(report.scenarios.length, 1);
  });

  it('stops when the Spotify cap is reached mid-generation', async () => {
    const fake = fakeTransport();
    const { report } = await run(fake, { caps: { spotify: 6 } });
    await settle(1_500);

    assert.equal(report.stopReason, 'spotify_cap');
    assert.equal(fake.count('spotify'), 6);
    assert.equal(report.scenarios.length, 1);
  });

  it('stops when the Last.fm cap is reached', async () => {
    const fake = fakeTransport();
    const { report } = await run(fake, { caps: { lastfm: 1 } });
    await settle(500);

    assert.equal(report.stopReason, 'lastfm_cap');
    assert.equal(fake.count('lastfm'), 1);
  });

  it('does not continue past a failed canary', async () => {
    const fake = fakeTransport(({ provider }) =>
      provider === 'lastfm'
        ? { data: { similartracks: { track: [] } } }
        : undefined,
    );
    const { report } = await run(fake);

    assert.equal(report.stopReason, 'canary_failed');
    assert.equal(report.scenarios.length, 1);
  });

  it('writes a report with no credentials and no music content', async () => {
    const dir = fs.mkdtempSync(
      path.join(os.tmpdir(), 'generation-benchmark-test-'),
    );
    const outFile = path.join(dir, 'results.json');
    try {
      const { report } = await run(fakeTransport(), {
        outFile,
        scenarios: SCENARIOS.slice(0, 2),
      });
      assert.deepEqual(
        report.scenarios.map((s) => s.outcome),
        ['success', 'success'],
      );
      const written = fs.readFileSync(outFile, 'utf8');
      for (const forbidden of [
        ...Object.values(SECRETS),
        TOKEN,
        CONTENT,
        'Fleetwood',
        'Dreams',
        'Radiohead',
        'spotify:track:',
        artistId('Radiohead'),
      ]) {
        assert.ok(!written.includes(forbidden), `report contains ${forbidden}`);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

// Database 15 keeps these counts apart from the budget of a local stack.
const redisTestUrl = process.env.REDIS_TEST_URL;

describe(
  'live wiring against real Redis, simulated providers',
  { skip: !redisTestUrl && 'REDIS_TEST_URL is not set' },
  () => {
    const USAGE = 'melofuse:lastfm-usage';
    let url;
    let redis;

    const clear = async () => {
      const keys = await redis.keys(`${USAGE}:*`);
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    };
    const live = (fake) =>
      runLiveBenchmark({
        env: { ...env, REDIS_URL: url },
        transport: fake.transport,
        pauseMs: 0,
        meta: {},
        scenarios: SCENARIOS.slice(0, 1),
      });

    before(() => {
      buildApi();
      const target = new URL(redisTestUrl);
      target.pathname = '/15';
      url = target.toString();
      const Redis = requireFromApi('ioredis');
      redis = new Redis(url);
    });
    after(async () => {
      await clear();
      await redis.quit();
      removeBuild();
    });
    beforeEach(clear);

    it('counts every Last.fm call in the budget the API uses', async () => {
      const fake = fakeTransport();
      const { report } = await live(fake);

      assert.equal(report.scenarios[0].outcome, 'success');
      assert.ok(fake.count('lastfm') > 0);
      assert.equal(await redis.zcard(`${USAGE}:window`), fake.count('lastfm'));
    });

    it('sends no Last.fm call during a cooldown another process opened', async () => {
      await redis.set(`${USAGE}:cooldown`, 'rate_limited', 'PX', 60_000);
      const fake = fakeTransport();
      await live(fake);

      assert.equal(fake.count('lastfm'), 0);
    });

    it('shares a provider rate limit before it returns', async () => {
      const fake = fakeTransport(({ provider }) =>
        provider === 'lastfm' ? { status: 429, data: {} } : undefined,
      );
      await live(fake);

      assert.equal(fake.count('lastfm'), 1);
      assert.equal(await redis.get(`${USAGE}:cooldown`), 'rate_limited');
    });
  },
);
