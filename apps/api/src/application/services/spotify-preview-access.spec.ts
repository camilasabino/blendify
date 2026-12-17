import { createSpotifyPreview } from '@/domain/preview/spotify-preview';
import { SPOTIFY_PREVIEW_TTL_MS } from '@/domain/preview/spotify-preview.policy';
import { previewPlaylist } from '@/application/use-cases/spotify-preview-world.testing';
import { readableLivePreview } from './spotify-preview-access';

const NOW = new Date('2026-10-30T12:00:00.000Z');

describe('readableLivePreview', () => {
  const preview = createSpotifyPreview(
    { ownerUserId: 'user-1', playlist: previewPlaylist() },
    NOW,
  );

  it('returns a live preview to its owner', () => {
    expect(readableLivePreview(preview, 'user-1', NOW)).toBe(preview);
  });

  it('does not return a preview past its lifetime, even if still stored', () => {
    const later = new Date(NOW.getTime() + SPOTIFY_PREVIEW_TTL_MS + 1);

    expect(readableLivePreview(preview, 'user-1', later)).toBeNull();
  });
});
