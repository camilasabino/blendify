CREATE OR REPLACE FUNCTION "forbid_users_truncate"() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF coalesce(current_setting('melofuse.allow_users_truncate', true), '') <> 'on' THEN
    RAISE EXCEPTION 'TRUNCATE on "users" bypasses the account deletion ledger'
      USING HINT = 'Delete rows instead, or run it inside a controlled maintenance procedure.';
  END IF;
  RETURN NULL;
END
$$;
