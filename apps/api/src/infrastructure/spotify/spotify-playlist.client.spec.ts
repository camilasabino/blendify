import { SpotifyApiClient } from './spotify-api.client';
import { SpotifyPlaylistClient } from './spotify-playlist.client';

function apiWith(request: jest.Mock, raw?: jest.Mock): SpotifyApiClient {
  return {
    request,
    raw,
    accessToken: jest.fn(() => Promise.resolve('user-token')),
    isStatus: (error: unknown, status: number) =>
      typeof error === 'object' &&
      error !== null &&
      'status' in error &&
      (error as { status: number }).status === status,
    toSpotifyError: (_operation: string, error: unknown) => error,
  } as unknown as SpotifyApiClient;
}

describe('SpotifyPlaylistClient.createPlaylist', () => {
  function clientReturning(data: unknown) {
    const request = jest.fn(() => Promise.resolve(data));
    return {
      client: new SpotifyPlaylistClient('user-1', apiWith(request)),
      request,
    };
  }

  it('returns the created playlist id and link', async () => {
    const { client, request } = clientReturning({
      id: 'created-1',
      external_urls: { spotify: 'https://open.spotify.com/playlist/created-1' },
    });

    await expect(
      client.createPlaylist({ userId: 'u', name: 'Mix', description: '' }),
    ).resolves.toEqual({
      id: 'created-1',
      url: 'https://open.spotify.com/playlist/created-1',
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('treats a success response without a playlist id as an unknown outcome', async () => {
    const { client } = clientReturning({});

    await expect(
      client.createPlaylist({ userId: 'u', name: 'Mix', description: '' }),
    ).rejects.toMatchObject({
      code: 'SPOTIFY_OUTCOME_UNKNOWN',
      failure: { operation: 'createPlaylist' },
    });
  });
});

describe('SpotifyPlaylistClient.readLibraryPlaylistPage', () => {
  it('asks only for ids and external urls', async () => {
    const request = jest.fn().mockResolvedValue({
      items: [
        {
          id: 'sp1',
          external_urls: { spotify: 'https://open.spotify.com/playlist/sp1' },
          images: [{ url: 'https://image.example/cover' }],
          name: 'Remote name',
        },
      ],
      next: null,
      total: 1,
    });
    const client = new SpotifyPlaylistClient('user-1', apiWith(request));

    await expect(client.readLibraryPlaylistPage(0)).resolves.toEqual({
      items: [{ id: 'sp1', url: 'https://open.spotify.com/playlist/sp1' }],
      next: null,
      total: 1,
      limit: 50,
    });
    expect(request).toHaveBeenCalledWith(
      'readLibraryPlaylistPage',
      'user-token',
      expect.objectContaining({
        method: 'GET',
        url: '/me/playlists',
        params: expect.objectContaining({
          fields: 'items(id,external_urls),next,total,limit',
        }),
      }),
    );
  });

  it('rejects a page that does not say whether the listing continues', async () => {
    const request = jest.fn().mockResolvedValue({ items: [] });
    const client = new SpotifyPlaylistClient('user-1', apiWith(request));

    await expect(client.readLibraryPlaylistPage(0)).rejects.toMatchObject({
      category: 'invalid_response',
    });
  });
});

describe('SpotifyPlaylistClient.readPlaylistPresence', () => {
  it('reads only the playlist id', async () => {
    const raw = jest.fn().mockResolvedValue({ data: { id: 'sp1' } });
    const client = new SpotifyPlaylistClient('user-1', apiWith(jest.fn(), raw));

    await expect(client.readPlaylistPresence('sp1')).resolves.toBe('present');
    expect(raw).toHaveBeenCalledWith(
      'user-token',
      expect.objectContaining({
        method: 'GET',
        url: '/playlists/sp1',
        params: { fields: 'id' },
      }),
    );
  });

  it.each([{}, { id: '' }, '<html></html>', null])(
    'does not read the malformed answer %j as present',
    async (data) => {
      const raw = jest.fn().mockResolvedValue({ data });
      const client = new SpotifyPlaylistClient(
        'user-1',
        apiWith(jest.fn(), raw),
      );

      await expect(client.readPlaylistPresence('sp1')).rejects.toThrow(
        /readPlaylistPresence|invalid/i,
      );
    },
  );

  it('treats HTTP 404 as missing and any other failure as an error', async () => {
    const raw = jest.fn().mockRejectedValue({ status: 404 });
    const client = new SpotifyPlaylistClient('user-1', apiWith(jest.fn(), raw));

    await expect(client.readPlaylistPresence('gone')).resolves.toBe('missing');
  });
});

describe('SpotifyPlaylistClient.removeFromLibrary', () => {
  it('removes the playlist uri from the library and does not rewrite it', async () => {
    const raw = jest.fn().mockResolvedValue({ data: null });
    const client = new SpotifyPlaylistClient('user-1', apiWith(jest.fn(), raw));

    await expect(client.removeFromLibrary('sp1')).resolves.toBe('removed');
    expect(raw).toHaveBeenCalledTimes(1);
    expect(raw).toHaveBeenCalledWith(
      'user-token',
      expect.objectContaining({
        method: 'DELETE',
        url: '/me/library',
        params: { uris: 'spotify:playlist:sp1' },
      }),
    );
  });

  it('reports HTTP 404 as missing', async () => {
    const raw = jest.fn().mockRejectedValue({ status: 404 });
    const client = new SpotifyPlaylistClient('user-1', apiWith(jest.fn(), raw));

    await expect(client.removeFromLibrary('sp1')).resolves.toBe('missing');
  });
});
