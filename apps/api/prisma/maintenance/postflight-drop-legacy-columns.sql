-- Read-only, aggregate counts only. Run it after the release that drops the
-- legacy columns is live. Expected: "legacy_columns_present" 0,
-- "drop_migration_applied" true, "unfinished_migrations" 0, and the totals equal
-- to the ones of preflight-drop-legacy-columns.sql. It never reads a dropped column.
SELECT
  (SELECT count(*) FROM "information_schema"."columns"
    WHERE "table_schema" = current_schema()
      AND (("table_name" = 'playlists'
            AND "column_name" IN ('tracks', 'imageUrl', 'syncedTrackCount'))
        OR ("table_name" = 'seed_usages' AND "column_name" = 'imageUrl'))) AS legacy_columns_present,
  EXISTS (SELECT 1 FROM "_prisma_migrations"
    WHERE "migration_name" = '20261213000000_drop_legacy_spotify_content_columns'
      AND "finished_at" IS NOT NULL
      AND "rolled_back_at" IS NULL) AS drop_migration_applied,
  (SELECT "migration_name" FROM "_prisma_migrations"
    WHERE "finished_at" IS NOT NULL
    ORDER BY "finished_at" DESC, "migration_name" DESC LIMIT 1) AS latest_migration,
  (SELECT count(*) FROM "_prisma_migrations"
    WHERE "finished_at" IS NULL AND "rolled_back_at" IS NULL) AS unfinished_migrations,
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
