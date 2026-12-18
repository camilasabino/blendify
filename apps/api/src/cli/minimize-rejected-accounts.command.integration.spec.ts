import {
  insertUser,
  requirePostgresForTests,
  testDatabaseUrl,
  TestDatabases,
  type TestDatabase,
} from '@/infrastructure/persistence/postgres-database.testing';
import { runMinimizeRejectedAccountsCommand } from './minimize-rejected-accounts.command';

const describeWithPostgres = requirePostgresForTests()
  ? describe
  : describe.skip;

const IMAGE = 'https://example.invalid/avatar.png';

describeWithPostgres('minimize-rejected-accounts against Postgres', () => {
  const databases = new TestDatabases(testDatabaseUrl!);
  let db: TestDatabase;

  beforeAll(() => {
    databases.prepare();
  }, 60_000);

  afterAll(() => {
    databases.dropAll();
  });

  beforeEach(() => {
    db = databases.fresh();
  });

  const run = (argv: string[]) =>
    runMinimizeRejectedAccountsCommand(argv, { DATABASE_URL: db.url });

  function account(
    id: string,
    { rejected, name = `Name ${id}` }: { rejected: boolean; name?: string },
  ) {
    insertUser(db, id);
    const credentials = rejected
      ? `"accessToken" = NULL, "refreshToken" = NULL, "credentialsRejectedAt" = now()`
      : `"credentialsRejectedAt" = NULL`;
    db.sql(
      `UPDATE users SET "displayName" = '${name}', "imageUrl" = '${IMAGE}', ${credentials} WHERE "id" = '${id}'`,
    );
  }

  const profiles = () =>
    db.rows<{ id: string; displayName: string; imageUrl: string | null }>(
      'SELECT "id", "displayName", "imageUrl" FROM users ORDER BY "id"',
    );

  const playlists = () => db.rows('SELECT * FROM playlists ORDER BY "id"');

  it('only counts by default', async () => {
    account('rejected', { rejected: true });
    const before = db.snapshot();

    await expect(run([])).resolves.toEqual({
      mode: 'dry-run',
      matching: 1,
      erased: 0,
    });

    expect(db.snapshot()).toEqual(before);
  });

  it('erases only the profile of rejected accounts, once', async () => {
    account('a-rejected', { rejected: true });
    account('b-rejected-blank', { rejected: true, name: '' });
    account('c-connected', { rejected: false });
    const before = playlists();

    await expect(run(['--confirm'])).resolves.toEqual({
      mode: 'confirm',
      matching: 2,
      erased: 2,
      remaining: 0,
    });

    expect(profiles()).toEqual([
      { id: 'a-rejected', displayName: '\u2014', imageUrl: null },
      { id: 'b-rejected-blank', displayName: '\u2014', imageUrl: null },
      { id: 'c-connected', displayName: 'Name c-connected', imageUrl: IMAGE },
    ]);
    expect(playlists()).toEqual(before);

    const after = db.snapshot();
    await expect(run(['--confirm'])).resolves.toEqual({
      mode: 'confirm',
      matching: 0,
      erased: 0,
      remaining: 0,
    });
    expect(db.snapshot()).toEqual(after);
  });
});
