-- Run once, immediately after restoring a database backup and before the API
-- serves traffic. A restored row can hold tokens that Spotify has since rotated
-- or revoked, so every account loses its stored Spotify credentials and its
-- owner has to reconnect. Nothing is deleted: accounts that were deleted after
-- the backup was taken come back without credentials and stay unusable until
-- their owner signs in again (see docs/deployment.md, section 23.7).
UPDATE "users"
SET "accessToken" = NULL,
    "refreshToken" = NULL,
    "authorizedAt" = NULL,
    "authorizedClientId" = NULL,
    "refreshStartedAt" = NULL,
    "credentialsRejectedAt" = now();
