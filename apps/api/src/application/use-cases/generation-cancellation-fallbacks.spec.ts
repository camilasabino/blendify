import { Logger } from '@nestjs/common';
import { GenerateDiscoverRequestSchema } from '@melofuse/contracts';
import { runCancellable } from '@/application/services/generation-cancellation';
import { GenerationCancelledError } from '@/domain/errors/generation-cancelled.error';
import { createWorld, titles } from './generation-harness.testing';
import { GeneratePlaylistUseCase } from './generate-playlist.use-case';

describe('cancelled generations and provider fallbacks', () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  it('propagates the cancellation instead of falling back or substituting an error', async () => {
    const world = createWorld({
      artists: ['Sade'],
      artistCharts: { Sade: titles('Sade', 8) },
      similarArtists: ['Maxwell', 'Aaliyah', 'Erykah Badu', 'Jill Scott'],
    });
    const controller = new AbortController();
    jest.spyOn(world.discovery, 'getSimilarArtists').mockImplementation(() => {
      controller.abort();
      return Promise.reject(new GenerationCancelledError());
    });
    const generator = new GeneratePlaylistUseCase(
      world.artistMix,
      world.genreMix,
      world.discover,
    );

    await expect(
      runCancellable(controller.signal, () =>
        generator.execute(
          GenerateDiscoverRequestSchema.parse({
            kind: 'discover_artist',
            artistId: world.artistId('Sade'),
            artist: world.snapshot('Sade'),
            popularity: 'balanced',
            targetTrackCount: 20,
          }),
        ),
      ),
    ).rejects.toThrow(GenerationCancelledError);

    expect(world.spotify.calls.map((call) => call.path)).not.toContain(
      '/search',
    );
  });
});
