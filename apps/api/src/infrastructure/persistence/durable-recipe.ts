import type {
  PlaylistGeneration,
  PlaylistSeedDto,
  TrackSeedDto,
} from '@blendify/contracts';

type NamedSeed = { id: string; name: string };

function named({ id, name }: NamedSeed): NamedSeed {
  return { id, name };
}

function trackSeed({ id, name, artistId, artistName }: TrackSeedDto) {
  return { id, name, artistId, artistName };
}

export function toDurableSeed(seed: PlaylistSeedDto): PlaylistSeedDto {
  if (seed.type === 'track') {
    return { type: seed.type, ...trackSeed(seed) };
  }
  return { type: seed.type, ...named(seed) };
}

export function toDurableGeneration(
  generation: PlaylistGeneration,
): PlaylistGeneration {
  switch (generation.kind) {
    case 'artist_mix':
    case 'genre_mix':
      return { ...generation, seeds: generation.seeds.map(named) };
    case 'discover_artist':
      return { ...generation, seed: named(generation.seed) };
    case 'discover_track':
      return { ...generation, seed: trackSeed(generation.seed) };
  }
}
