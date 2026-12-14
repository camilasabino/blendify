import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import {
  appliedRecipeConstraints,
  exclusionMatcher,
  selectAiTracks,
  type AiExclusions,
} from '@/domain/ai/ai-track-selection';
import {
  GeneratedPlaylist,
  pickLinkedCoverArtwork,
  trackCoverSource,
} from '@/domain/playlist/generated-playlist';
import { withAppliedRecipeConstraints } from '@/domain/playlist/recipe-constraints';
import type { TrackAcceptance } from '@/domain/services/accepted-track-pool';

export interface ExecutedRecipeConstraints {
  exclusions: AiExclusions;
  targetDurationMinutes: number | null;
  active: boolean;
}

export function readRecipeConstraints(request: {
  exclusions?: {
    artists: readonly string[];
    tracks: readonly { title: string; artist: string | null }[];
  };
  targetDurationMinutes?: number | null;
}): ExecutedRecipeConstraints {
  const exclusions: AiExclusions = {
    artists: [...(request.exclusions?.artists ?? [])],
    tracks: (request.exclusions?.tracks ?? []).map((track) => ({
      title: track.title,
      artist: track.artist,
    })),
  };
  const minutes = request.targetDurationMinutes;
  const targetDurationMinutes =
    typeof minutes === 'number' && minutes > 0 ? minutes : null;
  const active =
    exclusions.artists.length > 0 ||
    exclusions.tracks.length > 0 ||
    targetDurationMinutes !== null;

  return { exclusions, targetDurationMinutes, active };
}

export function acceptTrackExcluding(
  exclusions: AiExclusions,
  previous?: TrackAcceptance,
): TrackAcceptance | undefined {
  if (exclusions.artists.length === 0 && exclusions.tracks.length === 0) {
    return previous;
  }
  const isExcluded = exclusionMatcher(exclusions);
  return (track) => !isExcluded(track) && (previous?.(track) ?? true);
}

export function playlistWithExecutedConstraints(
  generated: GeneratedPlaylist,
  constraints: ExecutedRecipeConstraints,
  popularity?: string,
): GeneratedPlaylist {
  const tracks = selectAiTracks({
    tracks: generated.tracks,
    exclusions: constraints.exclusions,
    targetTrackCount: null,
    targetDurationMinutes: constraints.targetDurationMinutes,
  });
  if (tracks.length === 0) {
    throw BusinessRuleError.noTracksFound({ popularity });
  }

  const applied = appliedRecipeConstraints({
    exclusions: constraints.exclusions,
    targetTrackCount: null,
    targetDurationMinutes: constraints.targetDurationMinutes,
  });
  return rebuildPlaylist(generated, tracks, applied);
}

function rebuildPlaylist(
  generated: GeneratedPlaylist,
  tracks: GeneratedPlaylist['tracks'][number][],
  applied: ReturnType<typeof appliedRecipeConstraints>,
): GeneratedPlaylist {
  const keptCover =
    generated.coverArtwork !== undefined &&
    !generated.tracks.some(
      (track) =>
        !tracks.includes(track) &&
        track.albumImageUrl === generated.coverArtwork?.imageUrl,
    );

  return GeneratedPlaylist.create({
    name: generated.name,
    description: generated.description,
    generation: withAppliedRecipeConstraints(generated.generation, applied),
    seeds: [...generated.seeds],
    tracks: [...tracks],
    coverArtwork: keptCover
      ? generated.coverArtwork
      : pickLinkedCoverArtwork(tracks.map(trackCoverSource)),
  });
}
