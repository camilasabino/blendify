import { Logger } from '@nestjs/common';
import { ProviderOutcomeUnknownError } from '@/domain/errors/provider-outcome-unknown.error';
import { InvalidProviderResponseError } from '@/domain/errors/invalid-provider-response.error';
import {
  CreateProviderPlaylistInput,
  LibraryPlaylistPage,
  LibraryRemoval,
  PlaylistPresence,
  ProviderPlaylist,
} from '@/domain/repositories/music-provider.port';
import { SpotifyApiClient } from './spotify-api.client';

const MAX_COVER_IMAGE_BYTES = 256 * 1024;
export const LIBRARY_PLAYLISTS_PAGE_SIZE = 50;

export class SpotifyPlaylistClient {
  private readonly logger = new Logger(SpotifyPlaylistClient.name);

  constructor(
    private readonly userId: string | null,
    private readonly api: SpotifyApiClient,
  ) {}

  async createPlaylist(
    input: CreateProviderPlaylistInput,
  ): Promise<ProviderPlaylist> {
    const token = await this.api.accessToken(this.userId);
    const data = await this.api.request<{
      id?: string;
      external_urls?: { spotify?: string };
    } | null>('createPlaylist', token, {
      method: 'POST',
      url: '/me/playlists',
      data: {
        name: input.name,
        description: input.description,
        public: input.isPublic ?? false,
      },
    });
    if (!data?.id) {
      throw new ProviderOutcomeUnknownError(
        'Spotify createPlaylist returned no playlist id',
        {
          operation: 'createPlaylist',
          category: 'upstream_error',
          status: null,
        },
      );
    }
    return {
      id: data.id,
      url:
        data.external_urls?.spotify ??
        `https://open.spotify.com/playlist/${data.id}`,
    };
  }

  async addTracksToPlaylist(
    playlistId: string,
    trackUris: string[],
  ): Promise<void> {
    const token = await this.api.accessToken(this.userId);
    const chunkSize = 100;

    for (let i = 0; i < trackUris.length; i += chunkSize) {
      await this.api.request<unknown>('addTracksToPlaylist', token, {
        method: 'POST',
        url: `/playlists/${playlistId}/items`,
        data: { uris: trackUris.slice(i, i + chunkSize) },
      });
    }
  }

  async uploadPlaylistCover(
    playlistId: string,
    jpegBase64: string,
  ): Promise<void> {
    const token = await this.api.accessToken(this.userId);
    const cleaned = jpegBase64.replace(/^data:image\/jpeg;base64,/i, '').trim();
    const bytes = Buffer.from(cleaned, 'base64');
    if (bytes.length === 0) {
      throw new Error('Cover image is empty');
    }
    if (bytes.length > MAX_COVER_IMAGE_BYTES) {
      throw new Error('Cover image exceeds Spotify 256 KB limit');
    }

    await this.api.request<unknown>('uploadPlaylistCover', token, {
      method: 'PUT',
      url: `/playlists/${playlistId}/images`,
      data: cleaned,
      headers: { 'Content-Type': 'image/jpeg' },
      transformRequest: [(data: string) => data],
    });
  }

  async readLibraryPlaylistPage(offset: number): Promise<LibraryPlaylistPage> {
    const token = await this.api.accessToken(this.userId);
    const data = await this.api.request<unknown>(
      'readLibraryPlaylistPage',
      token,
      {
        method: 'GET',
        url: '/me/playlists',
        params: {
          limit: LIBRARY_PLAYLISTS_PAGE_SIZE,
          offset,
          fields: 'items(id,external_urls),next,total,limit',
        },
      },
    );
    return parseLibraryPlaylistPage(data);
  }

  async readPlaylistPresence(playlistId: string): Promise<PlaylistPresence> {
    const token = await this.api.accessToken(this.userId);
    try {
      const { data } = await this.api.raw<unknown>(token, {
        method: 'GET',
        url: `/playlists/${playlistId}`,
        params: { fields: 'id' },
      });
      if (!isPlaylistIdentity(data)) {
        throw new InvalidProviderResponseError('readPlaylistPresence');
      }
      return 'present';
    } catch (error) {
      if (error instanceof InvalidProviderResponseError) {
        throw error;
      }
      if (this.api.isStatus(error, 404)) {
        return 'missing';
      }
      throw this.api.toSpotifyError('readPlaylistPresence', error);
    }
  }

  async removeFromLibrary(playlistId: string): Promise<LibraryRemoval> {
    const token = await this.api.accessToken(this.userId);
    try {
      await this.api.raw(token, {
        method: 'DELETE',
        url: '/me/library',
        params: { uris: `spotify:playlist:${playlistId}` },
      });
      return 'removed';
    } catch (error) {
      if (this.api.isStatus(error, 404)) {
        return 'missing';
      }
      if (this.api.isStatus(error, 403)) {
        this.logger.warn(
          `removeFromLibrary was refused for playlist ${playlistId}`,
        );
      }
      throw this.api.toSpotifyError('removeFromLibrary', error);
    }
  }
}

function parseLibraryPlaylistPage(data: unknown): LibraryPlaylistPage {
  if (!isRecord(data) || !Array.isArray(data.items)) {
    throw new InvalidProviderResponseError('readLibraryPlaylistPage');
  }
  if (
    data.next !== undefined &&
    data.next !== null &&
    typeof data.next !== 'string'
  ) {
    throw new InvalidProviderResponseError('readLibraryPlaylistPage');
  }
  if (
    data.total !== undefined &&
    data.total !== null &&
    typeof data.total !== 'number'
  ) {
    throw new InvalidProviderResponseError('readLibraryPlaylistPage');
  }
  if (data.next === undefined && data.total === undefined) {
    throw new InvalidProviderResponseError('readLibraryPlaylistPage');
  }

  const items = [];
  for (const item of data.items) {
    if (item == null) {
      continue;
    }
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      item.id.length === 0
    ) {
      continue;
    }
    items.push({ id: item.id, url: externalUrl(item.external_urls) });
  }

  return {
    items,
    next:
      data.next === undefined
        ? undefined
        : typeof data.next === 'string'
          ? data.next
          : null,
    total: typeof data.total === 'number' ? data.total : null,
    limit: LIBRARY_PLAYLISTS_PAGE_SIZE,
  };
}

function externalUrl(value: unknown): string | null {
  if (!isRecord(value) || typeof value.spotify !== 'string') {
    return null;
  }
  const url = value.spotify.trim();
  return url.length > 0 ? url : null;
}

function isPlaylistIdentity(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string' && value.id.length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
