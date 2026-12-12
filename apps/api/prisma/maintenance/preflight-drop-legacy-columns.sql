-- Read-only, aggregate counts only: no row, id, token or Spotify content is
-- selected. Run it before merging the release that drops the legacy columns.
-- The four "residual" columns must be 0 and "unfinished_migrations" must be 0;
-- the remaining columns are the totals the migration must preserve.
SELECT
  (SELECT "migration_name" FROM "_prisma_migrations"
    WHERE "finished_at" IS NOT NULL
    ORDER BY "finished_at" DESC, "migration_name" DESC LIMIT 1) AS latest_migration,
  (SELECT count(*) FROM "_prisma_migrations"
    WHERE "finished_at" IS NULL AND "rolled_back_at" IS NULL) AS unfinished_migrations,
  (SELECT count(*) FROM "playlists"
    WHERE "tracks" IS DISTINCT FROM '[]'::jsonb) AS residual_playlist_tracks,
  (SELECT count(*) FROM "playlists"
    WHERE "imageUrl" IS NOT NULL) AS residual_playlist_images,
  (SELECT count(*) FROM "seed_usages"
    WHERE "imageUrl" IS NOT NULL) AS residual_seed_images,
  (SELECT count(*) FROM "playlists"
    WHERE "syncedTrackCount" IS NOT NULL
      AND "syncedTrackCount" <> "trackCount") AS residual_divergent_counts,
  (SELECT count(*) FROM "users") AS users,
  (SELECT count(*) FROM "users"
    WHERE "refreshToken" IS NOT NULL) AS users_with_credentials,
  (SELECT count(*) FROM "users"
    WHERE "termsAcceptedAt" IS NOT NULL) AS users_with_terms,
  (SELECT count(*) FROM "playlists") AS playlists,
  (SELECT COALESCE(sum("trackCount"), 0) FROM "playlists") AS songs,
  (SELECT count(*) FROM "seed_usages") AS seed_usages,
  (SELECT COALESCE(sum("useCount"), 0) FROM "seed_usages") AS seed_uses,
  (SELECT COALESCE(sum("artistMixCount"), 0) FROM "user_usage_stats") AS artist_mixes,
  (SELECT COALESCE(sum("genreMixCount"), 0) FROM "user_usage_stats") AS genre_mixes;
