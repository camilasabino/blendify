import { PopularityMode, TrackOrderMode } from '@melofuse/contracts';
import { Playlist } from './playlist.entity';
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

describe('Playlist entity', () => {
  it('creates a completed creation with the original counts', () => {
    const playlist = makePlaylist([makeTrack('t1', 90_000)]);
    expect(playlist.description).toBe('chill');
    expect(playlist.availability).toBe('available');
    expect(playlist.availabilityCheckedAt).toEqual(playlist.createdAt);
    expect(playlist.hasCover).toBe(false);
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
          version: 2,
          exclusions: { artists: [], tracks: [] },
          targetDurationMinutes: null,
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
          version: 2,
          exclusions: { artists: [], tracks: [] },
          targetDurationMinutes: null,
          popularity: PopularityMode.BALANCED,
          orderMode: TrackOrderMode.ARTIST,
          tracksPerSeed: 1,
          seeds: [{ id: 'a', name: 'A' }],
        },
      }),
    ).toThrow();
  });

  it('keeps the original name when linking Spotify', () => {
    const playlist = makePlaylist();
    playlist.linkToSpotify('sp1', 'https://open.spotify.com/playlist/sp1');
    expect(playlist.name.getValue()).toBe('Evening mix');
    expect(playlist.spotifyId).toBe('sp1');
    expect(playlist.spotifyUrl).toContain('sp1');
  });

  it('refreshes only the publication URL', () => {
    const playlist = makePlaylist([makeTrack('local', 90_000)]);
    playlist.linkToSpotify('sp1', 'https://open.spotify.com/playlist/sp1');

    playlist.refreshPublicationUrl(
      'https://open.spotify.com/playlist/sp1?si=new',
    );

    expect(playlist.name.getValue()).toBe('Evening mix');
    expect(playlist.trackCount).toBe(1);
    expect(playlist.totalDurationMs).toBe(90_000);
    expect(playlist.spotifyUrl).toBe(
      'https://open.spotify.com/playlist/sp1?si=new',
    );
  });

  it('rehydrates the stored counts without any track', () => {
    const playlist = Playlist.rehydrate({
      id: 'p1',
      userId: 'u1',
      name: PlaylistName.create('Rehydrated'),
      description: '',
      seeds: [{ type: 'artist', id: 'a1', name: 'A' }],
      generation: makePlaylist().generation,
      availability: 'available',
      availabilityCheckedAt: new Date('2026-01-01T00:00:00Z'),
      hasCover: true,
      trackCount: 25,
      totalDurationMs: 100_000,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect(playlist.tracks).toEqual([]);
    expect(playlist.trackCount).toBe(25);
    expect(playlist.totalDurationMs).toBe(100_000);
    expect(playlist.hasCover).toBe(true);
  });
});
