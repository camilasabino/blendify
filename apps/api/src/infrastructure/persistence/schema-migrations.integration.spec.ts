import {
  requirePostgresForTests,
  schemaDifference,
  testDatabaseUrl,
  TestDatabases,
} from './postgres-database.testing';

const describeWithPostgres = requirePostgresForTests()
  ? describe
  : describe.skip;

describeWithPostgres('Prisma migrations against Postgres', () => {
  const databases = new TestDatabases(testDatabaseUrl!);

  beforeAll(() => databases.prepare());
  afterAll(() => databases.dropAll());

  it('build exactly the schema that schema.prisma declares', () => {
    expect(schemaDifference(databases.fresh())).toEqual({
      status: 0,
      report: expect.stringContaining('No difference detected') as string,
    });
  });
});
