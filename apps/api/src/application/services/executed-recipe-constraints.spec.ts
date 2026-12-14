import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import { GeneratedPlaylist } from '@/domain/playlist/generated-playlist';
import type { GenerateArtistMixUseCase } from '@/application/use-cases/generate-artist-mix.use-case';
import type { GenerateDiscoverPlaylistUseCase } from '@/application/use-cases/generate-discover-playlist.use-case';
import type { GenerateGenreMixUseCase } from '@/application/use-cases/generate-genre-mix.use-case';
import {
  GeneratePlaylistUseCase,
  type PlaylistGenerationRequest,
} from '@/application/use-cases/generate-playlist.use-case';

function track(id: string, artist: string, minutes = 4): Track {
  return Track.create({
    id: TrackId.create(id),
    name: `Song ${id}`,
    artistId: ArtistId.create(`artist-${artist}`),
    artistName: artist,
    durationMs: minutes * 60_000,
    popularity: 50,
    uri: `spotify:track:${id}`,
  });
}

function playlist(tracks: Track[]): GeneratedPlaylist {
  return GeneratedPlaylist.create({
    name: 'Generated',
    generation: {
      version: 2,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
      kind: 'artist_mix',
      filters: {
        region: null,
        femaleVocals: false,
        releaseRange: null,
        excludeLive: false,
      },
      tracksPerSeed: 4,
      seeds: [{ id: 'artist-sade', name: 'Sade' }],
      popularity: 'balanced',
      orderMode: 'random',
    },
    seeds: [{ type: 'artist', id: 'artist-sade', name: 'Sade' }],
    tracks,
  });
}

const request = {
  kind: 'artist_mix' as const,
  name: '',
  description: '',
  popularity: 'balanced' as const,
  orderMode: 'random' as const,
  filters: {
    region: null,
    femaleVocals: false as const,
    releaseRange: null,
    excludeLive: false,
  },
  artistIds: ['artist-sade'],
  tracksPerSeed: 4,
};

function setup(result: GeneratedPlaylist) {
  const artistMix = jest
    .fn<
      Promise<GeneratedPlaylist>,
      [unknown, { acceptTrack?: (track: Track) => boolean } | undefined]
    >()
    .mockResolvedValue(result);
  const useCase = new GeneratePlaylistUseCase(
    { execute: artistMix } as unknown as GenerateArtistMixUseCase,
    { execute: jest.fn() } as unknown as GenerateGenreMixUseCase,
    { execute: jest.fn() } as unknown as GenerateDiscoverPlaylistUseCase,
  );
  return { artistMix, useCase };
}

describe('reused recipe constraints', () => {
  const songs = [
    track('sade-1', 'Sade'),
    track('radio-1', 'Radiohead'),
    track('sade-2', 'Sade'),
  ];

  it('leaves a manual generation unchanged when constraints are empty', async () => {
    const generated = playlist(songs);
    const { artistMix, useCase } = setup(generated);
    const manual: PlaylistGenerationRequest = {
      ...request,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: null,
    };

    await expect(useCase.execute(manual)).resolves.toBe(generated);
    expect(artistMix).toHaveBeenCalledWith(manual, undefined);
  });

  it('filters excluded artists before acceptance and records them on the recipe', async () => {
    const generated = playlist(songs);
    const { artistMix, useCase } = setup(generated);

    const result = await useCase.execute({
      ...request,
      exclusions: {
        artists: ['Radiohead'],
        tracks: [{ title: 'Song sade-2', artist: 'Sade' }],
      },
      targetDurationMinutes: null,
    });

    const acceptTrack = artistMix.mock.calls[0][1]?.acceptTrack;
    expect(acceptTrack?.(songs[0])).toBe(true);
    expect(acceptTrack?.(songs[1])).toBe(false);
    expect(result.tracks.map((item) => item.id.getValue())).toEqual(['sade-1']);
    expect(result.generation.exclusions).toEqual({
      artists: ['Radiohead'],
      tracks: [{ title: 'Song sade-2', artist: 'Sade' }],
    });
    expect(result.generation.targetDurationMinutes).toBeNull();
    expect(result.generation).toMatchObject({ tracksPerSeed: 4 });
  });

  it('trims to the saved duration without turning that pool size into an explicit count', async () => {
    const generated = playlist(songs);
    const { useCase } = setup(generated);

    const result = await useCase.execute({
      ...request,
      exclusions: { artists: [], tracks: [] },
      targetDurationMinutes: 8,
    });

    expect(result.tracks).toHaveLength(2);
    expect(result.generation.targetDurationMinutes).toBe(8);
    if (result.generation.kind === 'artist_mix') {
      expect(result.generation.tracksPerSeed).toBe(4);
    }
  });

  it('reports an empty selection when every track is excluded', async () => {
    const { useCase } = setup(playlist(songs));

    await expect(
      useCase.execute({
        ...request,
        exclusions: { artists: ['Sade', 'Radiohead'], tracks: [] },
      }),
    ).rejects.toMatchObject({ code: 'NO_TRACKS_FOUND' });
  });
});
