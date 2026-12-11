-- Run right before rolling back to the release that reads the track count from
-- "syncedTrackCount", which newer releases no longer write.
UPDATE "playlists"
SET "syncedTrackCount" = "trackCount"
WHERE "syncedTrackCount" IS DISTINCT FROM "trackCount";
