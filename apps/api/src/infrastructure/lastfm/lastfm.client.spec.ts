import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { DiscoveryProviderError } from '@/domain/errors/discovery-provider.error';
import { fakeClock, memoryBudget } from './lastfm-budget.testing';
import type { LastFmCache } from './lastfm-cache';
import { LastFmRequestBudget } from './lastfm-request-budget';
import type { LastFmBudgetStore } from './lastfm-request-policy';
import { LastFmClient } from './lastfm.client';

const mockCreateOutboundHttp = jest.fn((..._args: unknown[]) => ({}));

jest.mock('@/infrastructure/http/outbound-http.logging', () => ({
  createOutboundHttp: (...args: unknown[]) => mockCreateOutboundHttp(...args),
}));

describe('LastFmClient tag discovery', () => {
  const get = jest.fn();
  const getJson = jest.fn((): Promise<unknown> => Promise.resolve(null));
  const setJson = jest.fn((..._args: unknown[]) => Promise.resolve());
  const takeStats = jest.fn(() =>
    Promise.resolve({ cacheBytes: 1200, cacheEntries: 3 }),
  );
  const cache = { getJson, setJson, takeStats } as unknown as LastFmCache;
  let clock = fakeClock();

  function client(
    env: Record<string, string> = { LASTFM_API_KEY: 'test-key' },
  ): LastFmClient {
    mockCreateOutboundHttp.mockReturnValueOnce({ get });
    return new LastFmClient(new ConfigService(env), cache, memoryBudget(clock));
  }

  let warn: jest.SpiedFunction<typeof Logger.prototype.warn>;

  beforeEach(() => {
    get.mockReset();
    setJson.mockClear();
    clock = fakeClock();
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    warn.mockRestore();
  });

  function requestParams(call = 0): Record<string, unknown> {
    const [, config] = get.mock.calls[call] as [
      string,
      { params: Record<string, unknown> },
    ];
    return config.params;
  }

  function cachedKeys(): string[] {
    return setJson.mock.calls.map(([key]) => key as string);
  }

  it('reports the cache size in the usage line', async () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();

    await client().logUsage();

    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({
      event: 'lastfm.usage',
      cacheBytes: 1200,
      cacheEntries: 3,
    });
    log.mockRestore();
  });

  it('requests one page of a canonical tag as written', async () => {
    get.mockResolvedValue({
      data: { topartists: { artist: [{ name: 'Soda Stereo', mbid: 'm-1' }] } },
    });

    const artists = await client().getTopArtistsForTag('Argentina', 50, 3);

    const [, config] = get.mock.calls[0] as [
      string,
      { params: Record<string, unknown> },
    ];
    expect(config.params).toMatchObject({
      method: 'tag.getTopArtists',
      tag: 'argentina',
      limit: 50,
      page: 3,
    });
    expect(artists).toEqual([{ name: 'Soda Stereo', mbid: 'm-1' }]);
  });

  it('caches weighted artist tags under the artist name when no MBID is known', async () => {
    get.mockResolvedValue({
      data: {
        toptags: {
          tag: [
            { name: 'Rock', count: 53 },
            { name: 'argentina', count: '82' },
          ],
        },
      },
    });

    const tags = await client().getTopTagsForArtist({
      name: ' Charly García ',
    });

    expect(requestParams()).toMatchObject({
      method: 'artist.getTopTags',
      autocorrect: 1,
    });
    expect(requestParams()).not.toHaveProperty('mbid');
    expect(tags).toEqual([
      { name: 'Rock', count: 53 },
      { name: 'argentina', count: 82 },
    ]);
    expect(setJson).toHaveBeenCalledWith(
      'melofuse:lastfm:artist-tags:name:charly garcía',
      tags,
      expect.any(Number),
    );
  });

  it('serves artist tags from the cache without a request', async () => {
    getJson.mockResolvedValueOnce([{ name: 'rock', count: 100 }]);

    await expect(
      client().getTopTagsForArtist({ name: 'Soda Stereo' }),
    ).resolves.toEqual([{ name: 'rock', count: 100 }]);
    expect(get).not.toHaveBeenCalled();
  });

  it('treats an unknown artist as having no tags', async () => {
    get.mockResolvedValue({ data: { error: 6, message: 'not found' } });

    await expect(
      client().getTopTagsForArtist({ name: 'Nobody', mbid: 'mbid-unknown' }),
    ).resolves.toEqual([]);
  });

  it('caches an unknown artist chart briefly as empty', async () => {
    get.mockResolvedValue({ data: { error: 6, message: 'not found' } });

    await expect(
      client().getTopTracksForArtist({ name: 'Nobody' }, 50),
    ).resolves.toEqual([]);
    expect(setJson).toHaveBeenCalledWith(
      'melofuse:lastfm:artist-tracks:name:nobody|50',
      [],
      30 * 60 * 1000,
    );
  });

  it('still raises other artist chart errors', async () => {
    get.mockResolvedValue({
      data: { error: 29, message: 'Rate limit exceeded' },
    });

    await expect(
      client().getTopTracksForArtist({ name: 'Nobody' }),
    ).rejects.toMatchObject({
      category: 'rate_limited',
      lastFmErrorCode: 29,
      retryable: false,
    });
    expect(get).toHaveBeenCalledTimes(1);
    expect(setJson).not.toHaveBeenCalled();
  });

  it('looks up artist tags by MBID when Last.fm provided one', async () => {
    get.mockResolvedValue({ data: { toptags: { tag: [] } } });

    await client().getTopTagsForArtist({
      name: 'Sui Generis',
      mbid: ' MBID-Argentine-Band ',
    });

    expect(requestParams()).toMatchObject({
      method: 'artist.getTopTags',
      mbid: 'MBID-Argentine-Band',
    });
    expect(requestParams()).not.toHaveProperty('artist');
    expect(requestParams()).not.toHaveProperty('autocorrect');
    expect(cachedKeys()).toEqual([
      'melofuse:lastfm:artist-tags:mbid:mbid-argentine-band',
    ]);
  });

  it('looks up an artist chart by MBID and falls back to the name without one', async () => {
    get.mockResolvedValue({
      data: { toptracks: { track: [{ name: 'Botas Locas' }] } },
    });

    const tracks = await client().getTopTracksForArtist(
      { name: 'Sui Generis', mbid: 'mbid-argentine-band' },
      50,
    );
    await client().getTopTracksForArtist({ name: 'Sui Generis' }, 50);

    expect(requestParams(0)).toMatchObject({
      method: 'artist.getTopTracks',
      mbid: 'mbid-argentine-band',
      limit: 50,
    });
    expect(requestParams(0)).not.toHaveProperty('artist');
    expect(requestParams(1)).toMatchObject({
      method: 'artist.getTopTracks',
      artist: 'Sui Generis',
      autocorrect: 1,
    });
    expect(requestParams(1)).not.toHaveProperty('mbid');
    expect(tracks).toEqual([
      { artistName: 'Sui Generis', trackName: 'Botas Locas', rank: 1 },
    ]);
  });

  it('keeps homonymous artists with different MBIDs in separate cache entries', async () => {
    get.mockResolvedValue({ data: { toptags: { tag: [] } } });
    const lastFm = client();
    const argentine = { name: 'Sui Generis', mbid: 'mbid-argentine-band' };
    const homonym = { name: 'Sui Generis', mbid: 'mbid-other-artist' };

    await lastFm.getTopTagsForArtist(argentine);
    await lastFm.getTopTagsForArtist(homonym);
    await lastFm.getTopTagsForArtist({ name: 'Sui Generis' });
    await lastFm.getTopTracksForArtist(argentine, 50);
    await lastFm.getTopTracksForArtist(homonym, 50);
    await lastFm.getTopTracksForArtist({ name: 'Sui Generis' }, 50);

    expect(get.mock.calls.map((_, call) => requestParams(call).mbid)).toEqual([
      'mbid-argentine-band',
      'mbid-other-artist',
      undefined,
      'mbid-argentine-band',
      'mbid-other-artist',
      undefined,
    ]);
    expect(cachedKeys()).toEqual([
      'melofuse:lastfm:artist-tags:mbid:mbid-argentine-band',
      'melofuse:lastfm:artist-tags:mbid:mbid-other-artist',
      'melofuse:lastfm:artist-tags:name:sui generis',
      'melofuse:lastfm:artist-tracks:mbid:mbid-argentine-band|50',
      'melofuse:lastfm:artist-tracks:mbid:mbid-other-artist|50',
      'melofuse:lastfm:artist-tracks:name:sui generis|50',
    ]);
  });

  function httpError(status: number, data: unknown = {}) {
    return new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, {}, {
      status,
      statusText: '',
      data,
      headers: {},
      config: { headers: new AxiosHeaders() },
    } as AxiosResponse);
  }

  function loggedLines(): string {
    return warn.mock.calls.map((call) => String(call[0])).join('\n');
  }

  it('treats Last.fm error 33 as a permanent authentication failure', async () => {
    get.mockResolvedValue({
      data: {
        error: 33,
        message:
          'Pro Required - The owner of this API key must have an active Pro subscription to call this method',
      },
    });

    await expect(
      client().getSimilarArtists('Yusuf / Cat Stevens'),
    ).rejects.toBeInstanceOf(DiscoveryProviderError);
    await expect(
      client().getSimilarArtists('Yusuf / Cat Stevens'),
    ).rejects.toMatchObject({
      provider: 'lastfm',
      operation: 'artist.getSimilar',
      httpStatus: 200,
      lastFmErrorCode: 33,
      category: 'credentials_rejected',
      retryable: false,
    });

    expect(get).toHaveBeenCalledTimes(2);
    expect(setJson).not.toHaveBeenCalled();
    expect(loggedLines()).not.toContain('Pro Required');
    expect(loggedLines()).not.toContain('test-key');
    expect(JSON.parse(String(warn.mock.calls[0][0]))).toMatchObject({
      event: 'lastfm_request_failed',
      provider: 'lastfm',
      operation: 'artist.getSimilar',
      httpStatus: 200,
      lastFmErrorCode: 33,
      category: 'credentials_rejected',
      retryable: false,
    });
  });

  it('classifies an HTTP 403 access error without retrying or caching it', async () => {
    get.mockRejectedValue(
      httpError(403, {
        error: 33,
        message: 'Pro Required - secret payload api_key=test-key',
      }),
    );

    await expect(
      client().getSimilarTracks('Cher', 'Believe'),
    ).rejects.toMatchObject({
      operation: 'track.getSimilar',
      httpStatus: 403,
      lastFmErrorCode: 33,
      category: 'credentials_rejected',
      retryable: false,
    });
    expect(get).toHaveBeenCalledTimes(1);
    expect(setJson).not.toHaveBeenCalled();
    expect(loggedLines()).not.toContain('secret payload');
    expect(loggedLines()).not.toContain('test-key');
    expect(loggedLines()).not.toContain('api_key');
  });

  it('does not retry rate limiting and retries a provider 5xx once', async () => {
    get.mockRejectedValueOnce(
      httpError(429, { error: 29, message: 'Rate limit exceeded' }),
    );
    await expect(client().getTopArtistsForTag('rock')).rejects.toMatchObject({
      category: 'rate_limited',
      lastFmErrorCode: 29,
      httpStatus: 429,
      retryable: false,
    });
    expect(get).toHaveBeenCalledTimes(1);

    get.mockReset();
    warn.mockClear();
    get
      .mockRejectedValueOnce(httpError(503, { message: 'unavailable' }))
      .mockResolvedValueOnce({
        data: { topartists: { artist: [{ name: 'Soda Stereo' }] } },
      });

    await expect(client().getTopArtistsForTag('rock')).resolves.toEqual([
      { name: 'Soda Stereo' },
    ]);
    expect(get).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(warn.mock.calls[0][0]))).toMatchObject({
      event: 'lastfm_request_retry',
      category: 'provider_server',
      httpStatus: 503,
      retryable: true,
    });
  });

  it('retries a timeout once and rejects an invalid payload without caching it', async () => {
    get
      .mockRejectedValueOnce(new AxiosError('timeout', 'ECONNABORTED'))
      .mockResolvedValueOnce({
        data: { similarartists: { artist: [{ name: 'Neighbor' }] } },
      });

    await expect(
      client().getSimilarArtists('Soda Stereo'),
    ).resolves.toMatchObject([{ name: 'Neighbor' }]);
    expect(get).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(warn.mock.calls[0][0]))).toMatchObject({
      category: 'timeout',
      httpStatus: null,
      retryable: true,
    });

    get.mockReset();
    warn.mockClear();
    setJson.mockClear();
    get.mockResolvedValue({ data: null });
    await expect(
      client().getSimilarArtists('Soda Stereo'),
    ).rejects.toMatchObject({
      category: 'invalid_response',
      retryable: false,
    });
    expect(get).toHaveBeenCalledTimes(1);
    expect(setJson).not.toHaveBeenCalled();
  });

  it('drops the images Last.fm returns from results and cache entries', async () => {
    const image = [{ size: 'large', '#text': 'https://lastfm.example/a.png' }];
    const node = { name: 'Crudo', artist: { name: 'Charly García' }, image };

    get.mockResolvedValue({
      data: { similarartists: { artist: [{ name: 'Neighbor', image }] } },
    });
    const artists = await client().getSimilarArtists('Soda Stereo');

    get.mockResolvedValue({
      data: { topartists: { artist: [{ name: 'Neighbor', image }] } },
    });
    const tagArtists = await client().getTopArtistsForTag('rock');

    get.mockResolvedValue({ data: { similartracks: { track: [node] } } });
    const tracks = await client().getSimilarTracks(
      'Soda Stereo',
      'Persiana Americana',
    );

    expect([artists.length, tagArtists.length, tracks.length]).toEqual([
      1, 1, 1,
    ]);
    expect(
      JSON.stringify([artists, tagArtists, tracks, setJson.mock.calls]),
    ).not.toContain('lastfm.example');
  });

  it('reads a list that Last.fm collapsed into a single object', async () => {
    const node = { name: 'Crudo', artist: { name: 'Charly García' } };

    get.mockResolvedValue({
      data: { similarartists: { artist: { name: 'Neighbor' } } },
    });
    await expect(
      client().getSimilarArtists('Soda Stereo'),
    ).resolves.toMatchObject([{ name: 'Neighbor' }]);

    get.mockResolvedValue({ data: { tracks: { track: node } } });
    await expect(client().getTopTracksForTag('rock')).resolves.toMatchObject([
      { trackName: 'Crudo', artistName: 'Charly García' },
    ]);

    get.mockResolvedValue({ data: { similartracks: { track: node } } });
    await expect(
      client().getSimilarTracks('Soda Stereo', 'Persiana Americana'),
    ).resolves.toMatchObject([{ name: 'Crudo' }]);
  });

  it('discards a chart entry that names no artist', async () => {
    get.mockResolvedValue({
      data: {
        tracks: {
          track: [
            { name: 'Orphan' },
            { name: 'Crudo', artist: { name: 'Charly García' } },
          ],
        },
      },
    });

    const tracks = await client().getTopTracksForTag('rock');

    expect(tracks.map((track) => track.trackName)).toEqual(['Crudo']);
  });

  it('does not treat a non-numeric error field as a successful answer', async () => {
    get.mockResolvedValue({ data: { error: '29', message: 'Rate limited' } });

    await expect(
      client().getSimilarArtists('Soda Stereo'),
    ).rejects.toMatchObject({ category: 'invalid_response' });
    expect(setJson).not.toHaveBeenCalled();
  });

  it('keeps a legitimate empty chart distinct from a provider failure', async () => {
    get.mockResolvedValue({ data: { similarartists: { artist: [] } } });

    await expect(client().getSimilarArtists('Nobody')).resolves.toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    expect(setJson).toHaveBeenCalledWith(
      expect.stringContaining('similar-v3'),
      [],
      30 * 60 * 1000,
    );
  });

  it('keeps tracks from an earlier title variant when a later one fails', async () => {
    get
      .mockResolvedValueOnce({
        data: {
          similartracks: {
            track: [{ name: 'Strong Enough', artist: { name: 'Cher' } }],
          },
        },
      })
      .mockRejectedValue(httpError(502, { message: 'bad gateway' }));

    const tracks = await client().getSimilarTracks(
      'Cher',
      'Believe - Remastered',
      10,
    );

    expect(tracks).toMatchObject([
      { name: 'Strong Enough', artistName: 'Cher' },
    ]);
    expect(get).toHaveBeenCalledTimes(3);
    expect(setJson).toHaveBeenCalledWith(
      expect.any(String),
      tracks,
      30 * 60 * 1000,
    );
  });

  it('does not turn a miss followed by an access error into an empty success', async () => {
    get
      .mockResolvedValueOnce({ data: { error: 6, message: 'Track not found' } })
      .mockResolvedValueOnce({
        data: { error: 33, message: 'Pro Required - do not log' },
      });

    await expect(
      client().getSimilarTracks('Cher', 'Believe - Remastered'),
    ).rejects.toMatchObject({
      category: 'credentials_rejected',
      lastFmErrorCode: 33,
      retryable: false,
    });
    expect(get).toHaveBeenCalledTimes(2);
    expect(setJson).not.toHaveBeenCalled();
    expect(loggedLines()).not.toContain('Pro Required');
  });

  it('treats HTTP 200 error 4 as a missing track and as an authentication failure elsewhere', async () => {
    get.mockResolvedValue({ data: { error: 4, message: 'Track not found' } });

    await expect(client().getSimilarTracks('Cher', 'Believe')).resolves.toEqual(
      [],
    );
    expect(warn).not.toHaveBeenCalled();

    get.mockReset();
    warn.mockClear();
    get.mockResolvedValue({
      data: { error: 4, message: 'Authentication Failed' },
    });
    await expect(client().getSimilarArtists('Cher')).rejects.toMatchObject({
      category: 'authentication',
      lastFmErrorCode: 4,
      retryable: false,
    });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('honours Retry-After and sends nothing else while cooling down', async () => {
    const limited = httpError(429, { error: 29 });
    (limited.response as AxiosResponse).headers = { 'retry-after': '90' };
    get.mockRejectedValue(limited);
    const lastFm = client();

    await expect(lastFm.getTopArtistsForTag('rock')).rejects.toMatchObject({
      category: 'rate_limited',
      code: 'DISCOVERY_RATE_LIMITED',
      retryAfterSeconds: 90,
    });
    await expect(lastFm.getTopArtistsForTag('jazz')).rejects.toMatchObject({
      category: 'rate_limited',
      retryAfterSeconds: 90,
    });
    await expect(lastFm.getSimilarArtists('Cher')).rejects.toMatchObject({
      category: 'rate_limited',
    });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('opens a cooldown for error 29 inside an HTTP 200', async () => {
    get.mockResolvedValue({ data: { error: 29 } });
    const lastFm = client();

    await expect(lastFm.getTopTracksForTag('rock')).rejects.toMatchObject({
      category: 'rate_limited',
      retryAfterSeconds: 60,
    });
    await expect(lastFm.getTopTracksForTag('jazz')).rejects.toMatchObject({
      category: 'rate_limited',
    });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('keeps serving cached entries while cooling down', async () => {
    get.mockResolvedValue({ data: { error: 29 } });
    const lastFm = client();
    await expect(lastFm.getTopTracksForTag('rock')).rejects.toBeInstanceOf(
      DiscoveryProviderError,
    );
    getJson.mockResolvedValueOnce([{ name: 'rock', count: 100 }]);

    await expect(
      lastFm.getTopTagsForArtist({ name: 'Soda Stereo' }),
    ).resolves.toEqual([{ name: 'rock', count: 100 }]);
  });

  it('does not keep a partial similar-track list when rate limited midway', async () => {
    get
      .mockResolvedValueOnce({
        data: {
          similartracks: {
            track: [{ name: 'Strong Enough', artist: { name: 'Cher' } }],
          },
        },
      })
      .mockResolvedValue({ data: { error: 29 } });

    await expect(
      client().getSimilarTracks('Cher', 'Believe - Remastered', 10),
    ).rejects.toMatchObject({ category: 'rate_limited' });
    expect(setJson).not.toHaveBeenCalled();
  });

  it('pauses after Last.fm refuses access, without calling again', async () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    get.mockResolvedValue({ data: { error: 10 } });
    const lastFm = client();

    await expect(lastFm.getTopArtistsForTag('rock')).rejects.toMatchObject({
      category: 'credentials_rejected',
    });
    await expect(lastFm.getTopArtistsForTag('jazz')).rejects.toMatchObject({
      category: 'credentials_rejected',
      retryAfterSeconds: 300,
    });
    expect(get).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it.each([
    [
      'a code Last.fm refuses the key with',
      403,
      { error: 10 },
      'credentials_rejected',
    ],
    ['a suspended key', 403, { error: 26 }, 'credentials_rejected'],
    ['a bare 401', 401, {}, 'access_denied'],
    [
      'a 403 page from something in between',
      403,
      '<html>Forbidden</html>',
      'access_denied',
    ],
    ['a 403 with an unrelated code', 403, { error: 4 }, 'access_denied'],
    ['a 403 with a transient code', 403, { error: 16 }, 'access_denied'],
  ])(
    'ends the generation on %s and only calls it a rejection when Last.fm says so',
    async (_, status, body, category) => {
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      get.mockRejectedValue(httpError(status, body));
      const lastFm = client();

      await expect(lastFm.getTopArtistsForTag('rock')).rejects.toMatchObject({
        category,
        code: 'DISCOVERY_UNAVAILABLE',
        retryable: false,
      });
      await expect(lastFm.getTopArtistsForTag('jazz')).rejects.toMatchObject({
        category,
        retryAfterSeconds: 300,
      });
      expect(get).toHaveBeenCalledTimes(1);
      expect(JSON.parse(String(error.mock.calls[0][0]))).toMatchObject({
        event: `lastfm_${category}`,
      });
      error.mockRestore();
    },
  );

  it('does not send a request whose slot was reserved before a cooldown opened', async () => {
    const cooldown = jest
      .fn()
      .mockResolvedValue({ reason: 'rate_limited', waitMs: 60_000 });
    mockCreateOutboundHttp.mockReturnValueOnce({ get });
    const lastFm = new LastFmClient(
      new ConfigService({ LASTFM_API_KEY: 'test-key' }),
      cache,
      new LastFmRequestBudget(null, {
        clock: fakeClock(),
        store: {
          admit: () =>
            Promise.resolve({
              outcome: 'admitted',
              monthCount: 1,
              waitMs: 1000,
            }),
          cooldown,
        } as unknown as LastFmBudgetStore,
      }),
    );

    await expect(lastFm.getTopArtistsForTag('rock')).rejects.toMatchObject({
      category: 'rate_limited',
      retryAfterSeconds: 60,
    });
    expect(cooldown).toHaveBeenCalledTimes(1);
    expect(get).not.toHaveBeenCalled();
  });

  it('waits a jittered delay before the retry', async () => {
    get
      .mockRejectedValueOnce(httpError(503))
      .mockResolvedValueOnce({ data: { topartists: { artist: [] } } });

    await client().getTopArtistsForTag('rock');

    expect(clock.slept).toHaveLength(1);
    const [delay] = clock.slept;
    expect(delay).toBeGreaterThanOrEqual(250);
    expect(delay).toBeLessThanOrEqual(750);
  });

  it('neither calls Last.fm nor reads or writes its cache when switched off', async () => {
    const lastFm = client({ LASTFM_ENABLED: 'false' });
    getJson.mockClear();

    const lookups = [
      () => lastFm.getSimilarArtists('Cher'),
      () => lastFm.getSimilarTracks('Cher', 'Believe'),
      () => lastFm.getTopArtistsForTag('rock'),
      () => lastFm.getTopTracksForTag('rock'),
      () => lastFm.getTopTracksForArtist({ name: 'Cher' }),
      () => lastFm.getTopTagsForArtist({ name: 'Cher' }),
    ];
    for (const lookup of lookups) {
      await expect(lookup()).rejects.toMatchObject({
        category: 'disabled',
        code: 'DISCOVERY_UNAVAILABLE',
      });
    }

    expect(get).not.toHaveBeenCalled();
    expect(getJson).not.toHaveBeenCalled();
    expect(setJson).not.toHaveBeenCalled();
  });

  it('refuses to start with an unreadable kill switch', () => {
    expect(() => client({ LASTFM_ENABLED: 'off' })).toThrow(/LASTFM_ENABLED/);
  });
});
