-- Additive. The previous API never reads these objects and its DELETE on
-- "users" is recorded by the trigger, so it keeps working while this runs.
-- The lock below makes the activation atomic: a deletion that committed earlier
-- predates the coverage row, and every later one waits for this transaction and
-- fires the trigger. Never TRUNCATE "users" outside a controlled restore.
LOCK TABLE "users" IN SHARE ROW EXCLUSIVE MODE;

CREATE TABLE "account_deletions" (
    "userId" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "account_deletions_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX "account_deletions_deletedAt_idx" ON "account_deletions"("deletedAt");

CREATE TABLE "deletion_ledger_coverage" (
    "id" INTEGER NOT NULL,
    "lineageId" UUID NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deletion_ledger_coverage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "deletion_ledger_coverage_single_row" CHECK ("id" = 1)
);

CREATE FUNCTION "record_account_deletion"() RETURNS trigger
LANGUAGE plpgsql
SET search_path FROM CURRENT
AS $$
BEGIN
  INSERT INTO "account_deletions" ("userId", "deletedAt")
  VALUES (OLD."id", timezone('utc', clock_timestamp()))
  ON CONFLICT ("userId") DO NOTHING;
  RETURN OLD;
END
$$;

CREATE TRIGGER "users_record_deletion"
AFTER DELETE ON "users"
FOR EACH ROW EXECUTE FUNCTION "record_account_deletion"();

CREATE FUNCTION "forbid_users_truncate"() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF coalesce(current_setting('blendify.allow_users_truncate', true), '') <> 'on' THEN
    RAISE EXCEPTION 'TRUNCATE on "users" bypasses the account deletion ledger'
      USING HINT = 'Delete rows instead, or run it inside a controlled maintenance procedure.';
  END IF;
  RETURN NULL;
END
$$;

CREATE TRIGGER "users_forbid_truncate"
BEFORE TRUNCATE ON "users"
FOR EACH STATEMENT EXECUTE FUNCTION "forbid_users_truncate"();

INSERT INTO "deletion_ledger_coverage" ("id", "lineageId", "startedAt")
VALUES (1, gen_random_uuid(), timezone('utc', clock_timestamp()));
