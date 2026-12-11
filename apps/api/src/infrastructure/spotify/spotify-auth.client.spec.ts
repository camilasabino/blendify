import { ConfigService } from '@nestjs/config';
import { AxiosError, AxiosHeaders } from 'axios';
import { SpotifyAuthClient } from './spotify-auth.client';
import { SpotifyAccountRestrictedError } from './spotify-auth.errors';

const instances: Array<{ get: jest.Mock; post: jest.Mock }> = [];
const mockCreateOutboundHttp = jest.fn((..._args: unknown[]) => {
  const instance = { get: jest.fn(), post: jest.fn() };
  instances.push(instance);
  return instance;
});

jest.mock('@/infrastructure/http/outbound-http.logging', () => ({
  createOutboundHttp: (...args: unknown[]) => mockCreateOutboundHttp(...args),
}));

function axiosErrorWithStatus(status: number): AxiosError {
  const headers = new AxiosHeaders();
  return new AxiosError(
    'Request failed',
    'ERR_BAD_REQUEST',
    { headers },
    null,
    {
      status,
      statusText: '',
      headers,
      config: { headers },
      data: {},
    },
  );
}

function client(): { auth: SpotifyAuthClient; api: { get: jest.Mock } } {
  instances.length = 0;
  const auth = new SpotifyAuthClient(new ConfigService({}));
  // The accounts host is created first, the Web API host second.
  return { auth, api: instances[1] };
}

describe('SpotifyAuthClient', () => {
  it('does not force the consent screen on a routine login', () => {
    const authorizeUrl = new URL(
      new SpotifyAuthClient(
        new ConfigService({
          SPOTIFY_CLIENT_ID: 'client',
          SPOTIFY_REDIRECT_URI: 'http://127.0.0.1:3000/callback',
          SPOTIFY_SCOPES: 'playlist-read-private',
        }),
      ).getAuthorizationUrl('state-1'),
    );

    expect(authorizeUrl.searchParams.has('show_dialog')).toBe(false);
    expect(authorizeUrl.searchParams.get('scope')).toBe(
      'playlist-read-private',
    );
  });

  it('flags a profile refused with 403 as a restricted account', async () => {
    const { auth, api } = client();
    api.get.mockRejectedValueOnce(axiosErrorWithStatus(403));

    await expect(auth.getProfile('access-token')).rejects.toBeInstanceOf(
      SpotifyAccountRestrictedError,
    );
  });

  it('leaves any other profile failure untouched', async () => {
    const { auth, api } = client();
    api.get.mockRejectedValueOnce(axiosErrorWithStatus(500));

    await expect(auth.getProfile('access-token')).rejects.not.toBeInstanceOf(
      SpotifyAccountRestrictedError,
    );
  });
});
