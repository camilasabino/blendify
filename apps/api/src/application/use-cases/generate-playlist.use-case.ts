import { Injectable } from '@nestjs/common';
import {
  GenerateDiscoverRequestSchema,
  GenerateMixRequestSchema,
} from '@melofuse/contracts';
import type { z } from 'zod';
import { GeneratedPlaylist } from '@/domain/playlist/generated-playlist';
import type { TrackAcceptance } from '@/domain/services/accepted-track-pool';
import {
  measureGeneration,
  recordDeliveredTracks,
} from '@/application/services/generation-metrics';
import type { ProgressReporter } from '@/application/services/generation-progress.tracker';
import {
  acceptTrackExcluding,
  playlistWithExecutedConstraints,
  readRecipeConstraints,
} from '@/application/services/executed-recipe-constraints';
import { GenerateArtistMixUseCase } from './generate-artist-mix.use-case';
import { GenerateGenreMixUseCase } from './generate-genre-mix.use-case';
import { GenerateDiscoverPlaylistUseCase } from './generate-discover-playlist.use-case';

export interface PlaylistGenerationOptions {
  onProgress?: ProgressReporter;
  acceptTrack?: TrackAcceptance;
}

export type PlaylistGenerationRequest =
  | z.output<typeof GenerateMixRequestSchema>
  | z.output<typeof GenerateDiscoverRequestSchema>;

@Injectable()
export class GeneratePlaylistUseCase {
  constructor(
    private readonly artistMix: GenerateArtistMixUseCase,
    private readonly genreMix: GenerateGenreMixUseCase,
    private readonly discover: GenerateDiscoverPlaylistUseCase,
  ) {}

  execute(
    request: PlaylistGenerationRequest,
    options?: PlaylistGenerationOptions,
  ): Promise<GeneratedPlaylist> {
    return measureGeneration(request.kind, () =>
      this.generate(request, options),
    );
  }

  private async generate(
    request: PlaylistGenerationRequest,
    options?: PlaylistGenerationOptions,
  ): Promise<GeneratedPlaylist> {
    const constraints = readRecipeConstraints(request);
    const acceptTrack = acceptTrackExcluding(
      constraints.exclusions,
      options?.acceptTrack,
    );
    const forwarded =
      acceptTrack && acceptTrack !== options?.acceptTrack
        ? { ...options, acceptTrack }
        : options;
    const generated = await this.dispatch(request, forwarded);
    const playlist = constraints.active
      ? playlistWithExecutedConstraints(
          generated,
          constraints,
          request.popularity,
        )
      : generated;
    recordDeliveredTracks(playlist.tracks);
    return playlist;
  }

  private dispatch(
    request: PlaylistGenerationRequest,
    options?: PlaylistGenerationOptions,
  ): Promise<GeneratedPlaylist> {
    switch (request.kind) {
      case 'artist_mix':
        return this.artistMix.execute(request, generationOptions(options));
      case 'genre_mix':
        return this.genreMix.execute(request, generationOptions(options));
      default:
        return this.discover.execute(request, generationOptions(options));
    }
  }
}

function generationOptions(
  options?: PlaylistGenerationOptions,
): PlaylistGenerationOptions | undefined {
  const selected = {
    ...(options?.onProgress ? { onProgress: options.onProgress } : {}),
    ...(options?.acceptTrack ? { acceptTrack: options.acceptTrack } : {}),
  };
  return Object.keys(selected).length > 0 ? selected : undefined;
}
