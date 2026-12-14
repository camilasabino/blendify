import { PopularityMode, TrackOrderMode } from '@blendify/contracts';
import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { Playlist } from '@/domain/playlist/playlist.entity';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import type { PlaylistRepositoryPort } from '@/domain/repositories/playlist.repository.port';
import { GetPlaylistDetailUseCase } from './get-playlist-detail.use-case';

function makePlaylist(userId = 'user-1'): Playlist {
  const seed = { id: 'artist-1', name: 'Sade' };
  return Playlist.create({
    id: 'playlist-1',
    userId,
    name: 'Evening mix',
    seeds: [{ type: 'artist', ...seed }],
    tracks: [],
    generation: {
      kind: 'artist_mix',
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
      popularity: PopularityMode.BALANCED,
      orderMode: TrackOrderMode.ARTIST,
      tracksPerSeed: 10,
      seeds: [seed],
    },
  });
}

const track = Track.create({
  id: TrackId.create('track-1'),
  name: 'Smooth Operator',
  artistId: ArtistId.create('artist-1'),
  artistName: 'Sade',
  durationMs: 258_000,
  popularity: 70,
  uri: 'spotify:track:track-1',
});

function useCaseFor(
  playlist: Playlist | null,
  getPlaylistTracks = jest.fn().mockResolvedValue([track]),
) {
  const findById = jest.fn().mockResolvedValue(playlist);
  const forUser = jest.fn().mockReturnValue({ getPlaylistTracks });
  const useCase = new GetPlaylistDetailUseCase(
    { findById } as unknown as PlaylistRepositoryPort,
    { forUser },
  );
  return { useCase, findById, forUser, getPlaylistTracks };
}

function linkedPlaylist(userId = 'user-1'): Playlist {
  const playlist = makePlaylist(userId);
  playlist.linkToSpotify('sp1', 'https://open.spotify.com/playlist/sp1');
  return playlist;
}

describe('GetPlaylistDetailUseCase', () => {
  it('hydrates the tracks of the owner playlist from Spotify', async () => {
    const { useCase, forUser, getPlaylistTracks } =
      useCaseFor(linkedPlaylist());

    const result = await useCase.execute('user-1', 'playlist-1');

    expect(forUser).toHaveBeenCalledWith('user-1');
    expect(getPlaylistTracks).toHaveBeenCalledWith('sp1');
    expect(result).toMatchObject({
      id: 'playlist-1',
      name: 'Evening mix',
      kind: 'artist_mix',
      tracks: [{ id: 'track-1', name: 'Smooth Operator' }],
      generation: {
        orderMode: TrackOrderMode.ARTIST,
      },
    });
  });

  it('does not call Spotify for a playlist without a Spotify link', async () => {
    const { useCase, getPlaylistTracks } = useCaseFor(makePlaylist());

    await expect(
      useCase.execute('user-1', 'playlist-1'),
    ).resolves.toMatchObject({ tracks: [] });
    expect(getPlaylistTracks).not.toHaveBeenCalled();
  });

  it('reports a playlist that Spotify no longer has', async () => {
    const { useCase } = useCaseFor(
      linkedPlaylist(),
      jest.fn().mockResolvedValue(null),
    );

    await expect(useCase.execute('user-1', 'playlist-1')).rejects.toMatchObject(
      { code: 'SPOTIFY_PLAYLIST_UNAVAILABLE' },
    );
  });

  it('propagates a Spotify rate limit instead of returning an empty list', async () => {
    const limit = new BusinessRuleError('slow down', 'SPOTIFY_RATE_LIMITED');
    const { useCase } = useCaseFor(
      linkedPlaylist(),
      jest.fn().mockRejectedValue(limit),
    );

    await expect(useCase.execute('user-1', 'playlist-1')).rejects.toBe(limit);
  });

  it.each([
    ['a missing playlist', null],
    ["another user's playlist", linkedPlaylist('user-2')],
  ])('hides %s behind a not-found error', async (_case, playlist) => {
    const { useCase, getPlaylistTracks } = useCaseFor(playlist);

    await expect(useCase.execute('user-1', 'playlist-1')).rejects.toMatchObject(
      {
        code: 'PLAYLIST_NOT_FOUND',
        details: { id: 'playlist-1' },
      },
    );
    expect(getPlaylistTracks).not.toHaveBeenCalled();
  });
});
