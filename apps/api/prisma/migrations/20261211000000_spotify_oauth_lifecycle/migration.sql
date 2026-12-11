-- Additive except for the dropped NOT NULLs and the email scrub, so the previous
-- release keeps working while this runs.
ALTER TABLE "users"
  ALTER COLUMN "accessToken" DROP NOT NULL,
  ALTER COLUMN "refreshToken" DROP NOT NULL,
  ADD COLUMN "authorizedAt" TIMESTAMP(3),
  ADD COLUMN "authorizedClientId" TEXT,
  ADD COLUMN "credentialsCheckedAt" TIMESTAMP(3),
  ADD COLUMN "credentialsRejectedAt" TIMESTAMP(3),
  ADD COLUMN "refreshStartedAt" TIMESTAMP(3);

-- Blendify no longer requests or reads the Spotify email address.
UPDATE "users" SET "email" = NULL WHERE "email" IS NOT NULL;
