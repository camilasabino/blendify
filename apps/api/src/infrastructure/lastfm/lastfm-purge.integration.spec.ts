import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import {
  lastFmPurgeTargets,
  purgeLastFmData,
  type LastFmPurgeScope,
  type LastFmPurgeTarget,
} from './lastfm-purge';

const redisUrl = process.env.REDIS_TEST_URL;
const describeWithRedis = redisUrl ? describe : describe.skip;

describeWithRedis('purgeLastFmData against real Redis', () => {
  let client: Redis;
  let root: string;

  beforeAll(() => {
    client = new Redis(redisUrl ?? '');
  });

  afterAll(async () => {
    await client.quit();
  });

  beforeEach(() => {
    root = `melofuse:test:${randomUUID()}`;
  });

  afterEach(async () => {
    const keys = await client.keys(`${root}:*`);
    if (keys.length > 0) {
      await client.del(...keys);
    }
  });

  const LASTFM = [
    'lastfm:similar-v3:cher|40',
    'lastfm:similar-tracks-v4:cher|believe|50',
    'lastfm:tag-artists:rock|50',
    'lastfm:tag-tracks:rock|100|p1',
    'lastfm:artist-tracks:name:cher|50',
    'lastfm:artist-tags:name:cher',
  ];
  const DERIVED = ['preview:spotify:v1:abc', 'ai:session:def'];
  const KEPT = [
    'preview:spotify:v1:abc:destination',
    'preview:spotify:v1:abc:claim',
    'lastfm-usage:window',
    'catalog:artist:1',
    'rl:search:client',
    'owner:user-1',
  ];

  function targets(scope: LastFmPurgeScope): LastFmPurgeTarget[] {
    return lastFmPurgeTargets(scope).map((target) => ({
      ...target,
      match: target.match.replace('melofuse', root),
    }));
  }

  async function seed(): Promise<void> {
    await Promise.all(
      [...LASTFM, ...DERIVED, ...KEPT].map((key) =>
        client.set(`${root}:${key}`, '"value"', 'EX', 60),
      ),
    );
  }

  async function remaining(): Promise<string[]> {
    const keys = await client.keys(`${root}:*`);
    return keys.map((key) => key.slice(root.length + 1)).sort();
  }

  it('counts without deleting on a dry run', async () => {
    await seed();

    const counts = await purgeLastFmData(client, targets('termination'), {
      dryRun: true,
    });

    expect(counts.map(({ keys }) => keys)).toEqual([6, 1, 1]);
    expect(counts.every(({ bytes }) => bytes > 0)).toBe(true);
    await expect(remaining()).resolves.toHaveLength(
      LASTFM.length + DERIVED.length + KEPT.length,
    );
  });

  it('removes Last.fm and derived data only, and is idempotent', async () => {
    await seed();

    await purgeLastFmData(client, targets('termination'), { dryRun: false });

    await expect(remaining()).resolves.toEqual([...KEPT].sort());
    await expect(
      purgeLastFmData(client, targets('termination'), { dryRun: false }),
    ).resolves.toEqual(
      expect.arrayContaining([
        { namespace: 'lastfm-cache', keys: 0, bytes: 0, remaining: 0 },
      ]),
    );
  });

  it('removes only the former image namespaces', async () => {
    await seed();

    await purgeLastFmData(client, targets('images'), { dryRun: false });

    await expect(remaining()).resolves.toEqual(
      [...LASTFM.slice(3), ...DERIVED, ...KEPT].sort(),
    );
  });
});
