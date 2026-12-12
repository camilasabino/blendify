-- Refusals of scripts/backup/restore-database.sh that depend on the live
-- database. Run read-only first, then again inside the restore transaction
-- after the locks are held, so nothing can change between check and restore.
-- Variables: target_database, backup_started_at, lineage_id, migrations,
-- max_backup_age_days, check_sessions (on in the early run, off inside the
-- transaction: the locks, not session counting, are what stops a late writer).
SELECT set_config('blendify.restore.target_database', :'target_database', true) AS a,
       set_config('blendify.restore.backup_started_at', :'backup_started_at', true) AS b,
       set_config('blendify.restore.lineage_id', :'lineage_id', true) AS c,
       set_config('blendify.restore.migrations', :'migrations', true) AS d,
       set_config('blendify.restore.max_age_days', :'max_backup_age_days', true) AS e,
       set_config('blendify.restore.check_sessions', :'check_sessions', true) AS f
\gset guc_

DO $preconditions$
DECLARE
  started timestamp := timezone('utc', current_setting('blendify.restore.backup_started_at')::timestamptz);
  max_age interval := make_interval(days => current_setting('blendify.restore.max_age_days')::int);
  now_utc timestamp := timezone('utc', clock_timestamp());
  backup_migrations text[] := string_to_array(current_setting('blendify.restore.migrations'), ',');
  live_migrations text[];
  coverage record;
BEGIN
  IF current_database() <> current_setting('blendify.restore.target_database') THEN
    RAISE EXCEPTION 'restore refused: connected to %, not to the requested target database', current_database();
  END IF;

  IF current_setting('blendify.restore.check_sessions') = 'on' AND EXISTS (
    SELECT 1 FROM pg_stat_activity
    WHERE datname = current_database() AND pid <> pg_backend_pid() AND backend_type = 'client backend'
  ) THEN
    RAISE EXCEPTION 'restore refused: other sessions are connected to this database; stop every writer and close tunnels and consoles first';
  END IF;

  IF started > now_utc + interval '1 minute' THEN
    RAISE EXCEPTION 'restore refused: the backup is dated in the future relative to the database clock';
  END IF;
  IF now_utc - started > max_age THEN
    RAISE EXCEPTION 'restore refused: the backup is older than % days', current_setting('blendify.restore.max_age_days');
  END IF;

  IF to_regclass('public.account_deletions') IS NULL
     OR to_regclass('public.deletion_ledger_coverage') IS NULL
     OR to_regclass('public._prisma_migrations') IS NULL THEN
    RAISE EXCEPTION 'restore refused: the live deletion ledger is missing; its completeness cannot be established';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = to_regclass('public.users') AND tgname = 'users_record_deletion'
      AND NOT tgisinternal AND tgenabled IN ('O', 'A')
  ) THEN
    RAISE EXCEPTION 'restore refused: the live deletion trigger is missing or disabled';
  END IF;

  PERFORM count(*) FROM public.account_deletions;

  SELECT * INTO coverage FROM public.deletion_ledger_coverage;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'restore refused: the live deletion ledger has no coverage record';
  END IF;
  IF coverage."lineageId"::text <> current_setting('blendify.restore.lineage_id') THEN
    RAISE EXCEPTION 'restore refused: the backup belongs to a different deletion ledger than this database';
  END IF;
  IF coverage."startedAt" > started THEN
    RAISE EXCEPTION 'restore refused: the live ledger began recording after this backup started, so it cannot cover every later deletion';
  END IF;

  IF EXISTS (SELECT 1 FROM public._prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL) THEN
    RAISE EXCEPTION 'restore refused: a migration is unfinished in the live database';
  END IF;
  SELECT array_agg(migration_name ORDER BY migration_name) INTO live_migrations
  FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;
  IF live_migrations IS NULL
     OR cardinality(live_migrations) < cardinality(backup_migrations)
     OR live_migrations[1:cardinality(backup_migrations)] <> backup_migrations THEN
    RAISE EXCEPTION 'restore refused: the backup schema is not a prefix of the live schema history';
  END IF;
END
$preconditions$;
