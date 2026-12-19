import { artistRejectionCause } from '@/domain/artist/artist-name-match';
import type { Artist } from '@/domain/artist/artist.entity';
import { captureSpotifyCall, recordResolution } from './generation-metrics';

export async function searchArtistIdentity(
  query: string,
  search: () => Promise<Artist[]>,
  pick: (query: string, candidates: Artist[]) => Artist | undefined,
): Promise<{ candidates: Artist[]; match: Artist | undefined }> {
  const { value: candidates, ...call } = await captureSpotifyCall(search);
  const match = pick(query, candidates);
  if (match) {
    call.addSource({ artists: [match.id.getValue()] });
  }
  if (call.requested) {
    recordResolution(
      'artist',
      match
        ? 'resolved'
        : artistRejectionCause(
            query,
            candidates.map((candidate) => candidate.name),
          ),
    );
  }
  return { candidates, match };
}
