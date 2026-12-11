import { PopularityMode, TrackOrderMode } from '@blendify/contracts';
import { Playlist } from './playlist.entity';
import { PlaylistStatus } from './playlist-status';
import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import { PlaylistName } from '@/domain/value-objects/playlist-name.vo';
import { MAX_TRACKS } from '@/domain/constants';

function makeTrack(id: string, durationMs = 180_000): Track {
  return Track.create({
    id: TrackId.create(id),
    name: `Track ${id}`,
    artistId: ArtistId.create('artist-1'),
    artistName: 'Sade',
    durationMs,
    popularity: 70,
    uri: `spotify:track:${id}`,
  });
}

function makePlaylist(tracks: Track[] = []): Playlist {
  const seed = { id: 'artist-1', name: 'Sade' };
  return Playlist.create({
    id: 'playlist-1',
    userId: 'user-1',
    name: 'Evening mix',
    description: '  chill  ',
    seeds: [{ type: 'artist', ...seed }],
    tracks,
    generation: {
      kind: 'artist_mix',
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
      version: 1,
      popularity: PopularityMode.BALANCED,
      orderMode: TrackOrderMode.ARTIST,
      tracksPerSeed: 10,
      seeds: [seed],
    },
  });
}

describe('Playlist entity', () => {
  it('creates with trimmed description and pending status', () => {
    const playlist = makePlaylist([makeTrack('t1', 90_000)]);
    expect(playlist.description).toBe('chill');
    expect(playlist.status).toBe(PlaylistStatus.PENDING);
    expect(playlist.kind).toBe('artist_mix');
    expect(playlist.totalDurationMs).toBe(90_000);
    expect(playlist.trackCount).toBe(1);
  });

  it('rejects empty seeds and too many tracks', () => {
    expect(() =>
      Playlist.create({
        id: 'p1',
        userId: 'u1',
        name: 'x',
        seeds: [],
        tracks: [],
        generation: {
          kind: 'artist_mix',
          filters: {
            region: null,
            femaleVocals: false,
            releaseRange: null,
            excludeLive: false,
          },
          version: 1,
          popularity: PopularityMode.BALANCED,
          orderMode: TrackOrderMode.ARTIST,
          tracksPerSeed: 1,
          seeds: [],
        },
      }),
    ).toThrow(/seed/i);

    const tooMany = Array.from({ length: MAX_TRACKS + 1 }, (_, i) =>
      makeTrack(`t${i}`),
    );
    expect(() =>
      Playlist.create({
        id: 'p1',
        userId: 'u1',
        name: 'x',
        seeds: [{ type: 'artist', id: 'a', name: 'A' }],
        tracks: tooMany,
        generation: {
          kind: 'artist_mix',
          filters: {
            region: null,
            femaleVocals: false,
            releaseRange: null,
            excludeLive: false,
          },
          version: 1,
          popularity: PopularityMode.BALANCED,
          orderMode: TrackOrderMode.ARTIST,
          tracksPerSeed: 1,
          seeds: [{ id: 'a', name: 'A' }],
        },
      }),
    ).toThrow();
  });

  it('renames and links Spotify', () => {
    const playlist = makePlaylist();
    playlist.rename('New name');
    expect(playlist.name.getValue()).toBe('New name');

    playlist.linkToSpotify('sp1', 'https://open.spotify.com/playlist/sp1');
    expect(playlist.spotifyId).toBe('sp1');
    expect(playlist.spotifyUrl).toContain('sp1');
  });

  it('marks completed and failed', () => {
    const playlist = makePlaylist();
    playlist.markCompleted();
    expect(playlist.status).toBe(PlaylistStatus.COMPLETED);
    playlist.markFailed();
    expect(playlist.status).toBe(PlaylistStatus.FAILED);
  });

  it('syncs the name, track count and duration from Spotify', () => {
    const playlist = makePlaylist([makeTrack('local')]);
    playlist.linkToSpotify('sp1', 'https://open.spotify.com/playlist/sp1');

    playlist.syncFromSpotify({
      name: '  Remote Name  ',
      url: 'https://open.spotify.com/playlist/sp1',
      trackCount: 2,
      totalDurationMs: 150_000,
    });

    expect(playlist.name.getValue()).toBe('Remote Name');
    expect(playlist.trackCount).toBe(2);
    expect(playlist.totalDurationMs).toBe(150_000);
  });

  it('clears the duration when Spotify reports an empty playlist', () => {
    const playlist = makePlaylist([makeTrack('t1', 10_000)]);

    playlist.syncFromSpotify({
      name: 'Empty',
      url: 'https://open.spotify.com/playlist/sp1',
      trackCount: 0,
      totalDurationMs: 0,
    });

    expect(playlist.trackCount).toBe(0);
    expect(playlist.totalDurationMs).toBe(0);
  });

  it('rehydrates the stored counts without any track', () => {
    const playlist = Playlist.rehydrate({
      id: 'p1',
      userId: 'u1',
      name: PlaylistName.create('Rehydrated'),
      description: '',
      seeds: [{ type: 'artist', id: 'a1', name: 'A' }],
      generation: makePlaylist().generation,
      status: PlaylistStatus.COMPLETED,
      trackCount: 25,
      totalDurationMs: 100_000,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(playlist.tracks).toEqual([]);
    expect(playlist.trackCount).toBe(25);
    expect(playlist.totalDurationMs).toBe(100_000);
  });

  it('uses empty name fallback when Spotify sync name is blank', () => {
    const playlist = makePlaylist();
    playlist.syncFromSpotify({
      name: '   ',
      url: 'https://open.spotify.com/playlist/sp1',
      trackCount: 0,
      totalDurationMs: 0,
    });
    expect(playlist.name.getValue()).toBe('Evening mix');
  });

  it('keeps the known duration when a later sync reports zero for a non-empty playlist', () => {
    const playlist = makePlaylist();
    playlist.syncFromSpotify({
      name: 'Known duration',
      url: 'https://open.spotify.com/playlist/sp1',
      trackCount: 1,
      totalDurationMs: 180_000,
    });
    expect(playlist.totalDurationMs).toBe(180_000);

    playlist.syncFromSpotify({
      name: 'Known duration',
      url: 'https://open.spotify.com/playlist/sp1',
      trackCount: 1,
      totalDurationMs: 0,
    });
    expect(playlist.totalDurationMs).toBe(180_000);
  });
});
