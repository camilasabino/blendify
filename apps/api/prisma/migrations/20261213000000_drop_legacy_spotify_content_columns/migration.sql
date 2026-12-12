-- Irreversible: dropped columns cannot be restored without a database backup.
-- The precondition aborts the whole migration (one transaction) if any column
-- still holds data, so nothing is discarded silently.
DO $$
DECLARE
  residual_tracks bigint;
  residual_playlist_images bigint;
  residual_seed_images bigint;
  divergent_counts bigint;
BEGIN
  SELECT count(*) INTO residual_tracks
  FROM "playlists" WHERE "tracks" IS DISTINCT FROM '[]'::jsonb;

  SELECT count(*) INTO residual_playlist_images
  FROM "playlists" WHERE "imageUrl" IS NOT NULL;

  SELECT count(*) INTO residual_seed_images
  FROM "seed_usages" WHERE "imageUrl" IS NOT NULL;

  SELECT count(*) INTO divergent_counts
  FROM "playlists"
  WHERE "syncedTrackCount" IS NOT NULL AND "syncedTrackCount" <> "trackCount";

  IF residual_tracks + residual_playlist_images + residual_seed_images + divergent_counts > 0 THEN
    RAISE EXCEPTION
      'Legacy Spotify columns still hold data (playlists.tracks: %, playlists.imageUrl: %, seed_usages.imageUrl: %, playlists.syncedTrackCount differing from trackCount: %); run apps/api/prisma/maintenance/scrub-spotify-content.sql and retry',
      residual_tracks, residual_playlist_images, residual_seed_images, divergent_counts;
  END IF;
END
$$;

ALTER TABLE "playlists"
  DROP COLUMN "tracks",
  DROP COLUMN "imageUrl",
  DROP COLUMN "syncedTrackCount";

ALTER TABLE "seed_usages" DROP COLUMN "imageUrl";
