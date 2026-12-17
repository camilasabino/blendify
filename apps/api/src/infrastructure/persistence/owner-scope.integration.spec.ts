import { PrismaPlaylistRepository } from './prisma-playlist.repository';
import { PrismaUsageStatsRepository } from './prisma-usage-stats.repository';
import type { PrismaService } from './prisma.service';
import {
  insertUser,
  requirePostgresForTests,
  testDatabaseUrl,
  TestDatabases,
  type TestDatabase,
} from './postgres-database.testing';
import { Playlist } from '@/domain/playlist/playlist.entity';
import { previewPlaylist } from '@/application/use-cases/spotify-preview-world.testing';
import { fromTrackResponse } from '@/application/dto/playlist-response.dto';

const describeWithPostgres = requirePostgresForTests()
  ? describe
  : describe.skip;

describeWithPostgres('owner scope against Postgres', () => {
  const databases = new TestDatabases(testDatabaseUrl!);
  let db: TestDatabase;
  let prisma: ReturnType<TestDatabase['client']>;
  let playlists: PrismaPlaylistRepository;
  let stats: PrismaUsageStatsRepository;

  function creationOf(userId: string): Playlist {
    const source = previewPlaylist();
    return Playlist.create({
      id: `creation-${userId}`,
      userId,
      name: source.name,
      description: source.description,
      seeds: source.seeds,
      tracks: source.tracks.map(fromTrackResponse),
      generation: source.generation,
    });
  }

  beforeAll(() => databases.prepare());
  afterAll(() => databases.dropAll());

  beforeEach(async () => {
    db = databases.fresh();
    prisma = db.client();
    const service = prisma as unknown as PrismaService;
    playlists = new PrismaPlaylistRepository(service);
    stats = new PrismaUsageStatsRepository(service);
    for (const userId of ['user-a', 'user-b']) {
      insertUser(db, userId);
      await playlists.save(creationOf(userId), Buffer.from(`cover-${userId}`));
    }
  });

  afterEach(() => prisma.$disconnect());

  it('lists only the creations of the requesting user', async () => {
    const listed = await playlists.listLibrary('user-a', {});
    const page = await playlists.listLibraryPage('user-a', {
      limit: 10,
      offset: 0,
    });

    expect(listed.map((playlist) => playlist.id)).toEqual(['creation-user-a']);
    expect(page.items.map((playlist) => playlist.id)).toEqual([
      'creation-user-a',
    ]);
    expect(page.total).toBe(1);
  });

  it('reads a cover only for its owner', async () => {
    await expect(
      playlists.findCover('user-a', 'creation-user-a'),
    ).resolves.toEqual(Buffer.from('cover-user-a'));
    await expect(
      playlists.findCover('user-b', 'creation-user-a'),
    ).resolves.toBeNull();
  });

  it('resets the stats of the requesting user only', async () => {
    await stats.resetStats('user-a');

    expect(
      db.rows(`SELECT "userId" FROM seed_usages ORDER BY "userId"`),
    ).toEqual([{ userId: 'user-b' }]);
    expect(
      db.rows(`SELECT "userId" FROM user_usage_stats ORDER BY "userId"`),
    ).toEqual([{ userId: 'user-b' }]);
  });
});
