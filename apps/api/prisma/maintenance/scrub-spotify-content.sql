-- Only for a database that still has the legacy Spotify columns, such as one
-- restored from a dump taken before migration
-- 20261213000000_drop_legacy_spotify_content_columns. Run it before the API's
-- pre-deploy: that migration refuses to drop columns that still hold content.
-- Against a database where they are already dropped it fails and changes nothing.
-- Safe to repeat.
BEGIN;

UPDATE "playlists"
SET "seeds" = (
  SELECT COALESCE(
    jsonb_agg(
      CASE
        WHEN jsonb_typeof("seed") = 'object' THEN "seed" - ARRAY[
          'imageUrl', 'externalUrl', 'albumImageUrl', 'albumName', 'uri',
          'durationMs', 'popularity', 'previewUrl', 'isrc'
        ]
        ELSE "seed"
      END
      ORDER BY "position"
    ),
    '[]'
  )
  FROM jsonb_array_elements("seeds") WITH ORDINALITY AS "item"("seed", "position")
)
WHERE jsonb_typeof("seeds") = 'array';

UPDATE "playlists"
SET "generation" = jsonb_set("generation", '{seeds}', (
  SELECT COALESCE(
    jsonb_agg(
      CASE
        WHEN jsonb_typeof("seed") = 'object' THEN "seed" - ARRAY[
          'imageUrl', 'externalUrl', 'albumImageUrl', 'albumName', 'uri',
          'durationMs', 'popularity', 'previewUrl', 'isrc'
        ]
        ELSE "seed"
      END
      ORDER BY "position"
    ),
    '[]'
  )
  FROM jsonb_array_elements("generation"->'seeds') WITH ORDINALITY AS "item"("seed", "position")
))
WHERE jsonb_typeof("generation"->'seeds') = 'array';

UPDATE "playlists"
SET "generation" = jsonb_set("generation", '{seed}', ("generation"->'seed') - ARRAY[
  'imageUrl', 'externalUrl', 'albumImageUrl', 'albumName', 'uri',
  'durationMs', 'popularity', 'previewUrl', 'isrc'
])
WHERE jsonb_typeof("generation"->'seed') = 'object';

-- The previous release reads the track count from this column.
UPDATE "playlists"
SET "syncedTrackCount" = "trackCount"
WHERE "syncedTrackCount" IS NULL;

UPDATE "playlists" SET "tracks" = '[]', "imageUrl" = NULL;

UPDATE "seed_usages" SET "imageUrl" = NULL;

COMMIT;
