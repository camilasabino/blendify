-- Last files of the restore transaction, after the objects of the backup were
-- recreated. Matching uses the internal account id only: an account recreated
-- after a deletion has a new id and is kept. Variables: lineage_id,
-- coverage_started_at, migrations.
SET LOCAL search_path TO public;

SELECT set_config('melofuse.restore.lineage_id', :'lineage_id', true) AS a,
       set_config('melofuse.restore.coverage_started_at', :'coverage_started_at', true) AS b,
       set_config('melofuse.restore.migrations', :'migrations', true) AS c
\gset guc_

DO $schema$
DECLARE
  restored_migrations text[];
  restored_coverage record;
  preserved record;
BEGIN
  SELECT array_agg(migration_name ORDER BY migration_name) INTO restored_migrations
  FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;
  IF restored_migrations IS DISTINCT FROM string_to_array(current_setting('melofuse.restore.migrations'), ',') THEN
    RAISE EXCEPTION 'restore refused: the archive schema does not match its manifest';
  END IF;

  SELECT * INTO restored_coverage FROM public.deletion_ledger_coverage;
  SELECT * INTO preserved FROM pg_temp.restore_preserved_coverage;
  IF restored_coverage IS NULL
     OR restored_coverage."lineageId"::text <> current_setting('melofuse.restore.lineage_id')
     OR restored_coverage."lineageId" <> preserved."lineageId"
     OR to_char(restored_coverage."startedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') <> current_setting('melofuse.restore.coverage_started_at') THEN
    RAISE EXCEPTION 'restore refused: the archive coverage does not match its manifest or the live ledger';
  END IF;
END
$schema$;

INSERT INTO public.account_deletions ("userId", "deletedAt")
SELECT "userId", "deletedAt" FROM pg_temp.restore_preserved_ledger
ON CONFLICT ("userId") DO UPDATE
  SET "deletedAt" = GREATEST(public.account_deletions."deletedAt", EXCLUDED."deletedAt");

DO $reconcile$
DECLARE
  removed bigint;
BEGIN
  DELETE FROM public.users WHERE "id" IN (SELECT "userId" FROM public.account_deletions);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RAISE NOTICE 'removed % restored account(s) that were deleted after the backup', removed;
END
$reconcile$;

\ir quarantine-restored-accounts.sql

DO $verify$
BEGIN
  IF EXISTS (SELECT 1 FROM public.users u JOIN public.account_deletions d ON d."userId" = u."id") THEN
    RAISE EXCEPTION 'restore refused: a restored account still matches a deletion marker';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_temp.restore_preserved_ledger p
    WHERE NOT EXISTS (SELECT 1 FROM public.account_deletions a WHERE a."userId" = p."userId")
  ) THEN
    RAISE EXCEPTION 'restore refused: the live deletion ledger was not fully preserved';
  END IF;
  IF EXISTS (SELECT 1 FROM public.users WHERE "accessToken" IS NOT NULL OR "refreshToken" IS NOT NULL) THEN
    RAISE EXCEPTION 'restore refused: credential quarantine is incomplete';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = to_regclass('public.users') AND tgname = 'users_record_deletion'
      AND NOT tgisinternal AND tgenabled IN ('O', 'A')
  ) THEN
    RAISE EXCEPTION 'restore refused: the deletion trigger was not restored';
  END IF;
  RAISE NOTICE 'accounts: %, deletion markers: %',
    (SELECT count(*) FROM public.users), (SELECT count(*) FROM public.account_deletions);
END
$verify$;
