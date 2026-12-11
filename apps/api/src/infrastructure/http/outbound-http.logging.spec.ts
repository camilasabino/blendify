import { Logger } from '@nestjs/common';
import {
  AxiosError,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from 'axios';
import { runWithRequestId } from '@/application/services/request-correlation';
import {
  contentFreeOutboundUrl,
  createOutboundHttp,
  resolveOutboundUrl,
} from './outbound-http.logging';

describe('outbound http logging', () => {
  it('builds an absolute url from baseURL, path and params', () => {
    const url = resolveOutboundUrl({
      baseURL: 'https://api.spotify.com/v1/',
      url: '/search',
      method: 'get',
      params: { q: 'sade', type: 'artist', limit: 5 },
      headers: {},
    } as never);

    expect(url).toBe(
      'https://api.spotify.com/v1/search?q=sade&type=artist&limit=5',
    );
  });

  it.each([
    [
      'https://api.spotify.com/v1/search?q=artist%3A%22PROVIDER_ARTIST_SENTINEL%22&type=artist&limit=5&market=AR',
      'https://api.spotify.com/v1/search?q=***&type=artist&limit=5&market=AR',
    ],
    [
      'https://api.spotify.com/v1/playlists/3cEYpjA9oz9GiPac4AsH4n/items?limit=100&offset=0',
      'https://api.spotify.com/v1/playlists/:id/items?limit=100&offset=0',
    ],
    [
      'https://ws.audioscrobbler.com/2.0/?method=track.getSimilar&artist=Cher&track=Believe&api_key=secret&format=json',
      'https://ws.audioscrobbler.com/2.0/?method=track.getSimilar&artist=***&track=***&api_key=***&format=json',
    ],
    [
      'https://soundiiz.com/go/import-playlist?code=oauth-code&access_token=secret',
      'https://soundiiz.com/go/import-playlist?code=***&access_token=***',
    ],
  ])('keeps only operational metadata in the URL: %s', (raw, expected) => {
    expect(contentFreeOutboundUrl(raw)).toBe(expected);
  });
});

describe('outbound http logging of requests', () => {
  const body = {
    access_token: 'SYNTHETIC_ACCESS_TOKEN',
    refresh_token: 'SYNTHETIC_REFRESH_TOKEN',
    tracks: [{ name: 'SYNTHETIC_TRACK_TITLE' }],
  };
  const adapter: AxiosAdapter = (config: InternalAxiosRequestConfig) => {
    const response = {
      data: body,
      status: config.url?.includes('fail') ? 400 : 200,
      statusText: '',
      headers: {},
      config,
    };
    return response.status === 200
      ? Promise.resolve(response)
      : Promise.reject(
          new AxiosError('failed', 'ERR_BAD_REQUEST', config, {}, response),
        );
  };

  afterEach(() => jest.restoreAllMocks());

  it('logs method, URL shape, status, timing and request id only', async () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();

    await runWithRequestId('request-1', () =>
      createOutboundHttp({ adapter }).post(
        'https://accounts.spotify.com/api/token?code=ABC',
        'grant_type=refresh_token&refresh_token=SYNTHETIC_REFRESH_TOKEN',
        { headers: { Authorization: 'Basic SYNTHETIC_BASIC' } },
      ),
    );

    expect(JSON.parse(String(log.mock.calls[0][0]))).toEqual({
      type: 'outbound_http',
      method: 'POST',
      url: 'https://accounts.spotify.com/api/token?code=***',
      status: 200,
      durationMs: expect.any(Number) as number,
      requestId: 'request-1',
    });
  });

  it('never logs bodies or credentials, even for failures', async () => {
    const lines: string[] = [];
    jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((line) => void lines.push(String(line)));
    jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation((line) => void lines.push(String(line)));
    const http = createOutboundHttp({ adapter });

    await http.get('https://api.spotify.com/v1/ok', {
      headers: { Authorization: 'Bearer SYNTHETIC_ACCESS_TOKEN' },
    });
    await http
      .get('https://api.spotify.com/v1/fail', {
        headers: { Authorization: 'Bearer SYNTHETIC_ACCESS_TOKEN' },
      })
      .catch(() => undefined);

    expect(lines).toHaveLength(2);
    expect(lines.join('\n')).not.toMatch(/SYNTHETIC|Bearer|Authorization/);
  });
});
