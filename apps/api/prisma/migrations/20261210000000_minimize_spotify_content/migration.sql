-- Data-destructive but compatible with the previous release: columns stay, so
-- it keeps serving during pre-deploy and after a rollback. Drop them later.
ALTER TABLE "playlists" ALTER COLUMN "tracks" SET DEFAULT '[]';

UPDATE "playlists"
SET "totalDurationMs" = (
  SELECT COALESCE(SUM(("track"->>'durationMs')::numeric), 0)
  FROM jsonb_array_elements("tracks") AS "track"
  WHERE jsonb_typeof("track"->'durationMs') = 'number'
)
WHERE "totalDurationMs" = 0 AND jsonb_typeof("tracks") = 'array';

-- The previous release shows "syncedTrackCount" over any other count.
UPDATE "playlists"
SET "trackCount" = COALESCE(
  "syncedTrackCount",
  CASE WHEN jsonb_typeof("tracks") = 'array' THEN jsonb_array_length("tracks") END,
  0
)
WHERE "trackCount" = 0 OR "syncedTrackCount" IS NOT NULL;

-- The previous release reads the track count from this column.
UPDATE "playlists"
SET "syncedTrackCount" = "trackCount"
WHERE "syncedTrackCount" IS NULL;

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

UPDATE "playlists" SET "tracks" = '[]', "imageUrl" = NULL;

UPDATE "seed_usages" SET "imageUrl" = NULL;
