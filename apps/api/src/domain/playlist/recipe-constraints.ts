import type { PlaylistGeneration } from '@melofuse/contracts';

export interface AppliedRecipeConstraints {
  exclusions: PlaylistGeneration['exclusions'];
  targetDurationMinutes: PlaylistGeneration['targetDurationMinutes'];
}

export function withAppliedRecipeConstraints<T extends PlaylistGeneration>(
  generation: T,
  applied: AppliedRecipeConstraints,
): T {
  return {
    ...generation,
    exclusions: {
      artists: [...applied.exclusions.artists],
      tracks: applied.exclusions.tracks.map((track) => ({ ...track })),
    },
    targetDurationMinutes: applied.targetDurationMinutes,
  };
}
