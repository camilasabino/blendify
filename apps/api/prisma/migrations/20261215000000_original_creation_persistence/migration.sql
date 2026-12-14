-- Local Library reset. Deletes Blendify playlist rows only.
-- Does not call Spotify and does not touch users, credentials, stats, or seed usage.
DELETE FROM "playlists";

ALTER TABLE "playlists" DROP COLUMN "status";
ALTER TABLE "playlists" DROP COLUMN "tracksPerSeed";
DROP TYPE "PlaylistStatus";

CREATE TYPE "PlaylistAvailability" AS ENUM ('available', 'absent', 'not_found', 'unknown');

ALTER TABLE "playlists"
  ADD COLUMN "availability" "PlaylistAvailability" NOT NULL DEFAULT 'unknown',
  ADD COLUMN "availabilityCheckedAt" TIMESTAMP(3);

CREATE TABLE "playlist_covers" (
  "playlistId" TEXT NOT NULL,
  "image" BYTEA NOT NULL,
  "byteSize" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "playlist_covers_pkey" PRIMARY KEY ("playlistId")
);

ALTER TABLE "playlist_covers"
  ADD CONSTRAINT "playlist_covers_playlistId_fkey"
  FOREIGN KEY ("playlistId") REFERENCES "playlists"("id") ON DELETE CASCADE ON UPDATE CASCADE;
