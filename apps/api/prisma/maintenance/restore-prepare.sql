-- First file of the restore transaction. It takes the locks that stop
-- concurrent deletions, re-checks the preconditions under them, keeps a copy of
-- the live ledger and empties the public schema for the restored objects.
-- Nothing here is committed unless the whole restore succeeds.
SET LOCAL lock_timeout = '15s';
SET LOCAL statement_timeout = '15min';

LOCK TABLE public.users, public.account_deletions, public.deletion_ledger_coverage IN ACCESS EXCLUSIVE MODE;

\set check_sessions off
\ir restore-preconditions.sql

CREATE TEMP TABLE restore_preserved_ledger ON COMMIT DROP AS
  SELECT "userId", "deletedAt" FROM public.account_deletions;
CREATE TEMP TABLE restore_preserved_coverage ON COMMIT DROP AS
  SELECT "lineageId", "startedAt" FROM public.deletion_ledger_coverage;

DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
