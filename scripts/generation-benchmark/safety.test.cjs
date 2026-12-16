'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, describe, it } = require('node:test');
const { buildApi, removeBuild, requireFromApi } = require('./build.cjs');
const { runBenchmark } = require('./benchmark.cjs');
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
      data:
        override?.data ??
        (lastfm
          ? lastfmBody(config.params.method)
          : spotifyBody(config.url, config.params ?? {})),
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
const run = (fake, extra = {}) =>
  runBenchmark({
    env,
    transport: fake.transport,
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

describe('full harness on the real product code, simulated providers', () => {
  before(buildApi);
  after(removeBuild);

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
    const fake = fakeTransport(({ provider }) =>
      provider === 'lastfm' ? { data: { error: 29 } } : undefined,
    );
    const { report } = await run(fake);

    assert.equal(report.stopReason, 'lastfm_rate_limited');
    assert.equal(fake.count('lastfm'), 1);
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
