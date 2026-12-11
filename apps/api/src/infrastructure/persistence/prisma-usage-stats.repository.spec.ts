import { PrismaUsageStatsRepository } from './prisma-usage-stats.repository';
import type { PrismaService } from './prisma.service';

function makePrisma(overrides: Record<string, unknown> = {}) {
  const seedUsageUpsert = jest.fn().mockResolvedValue(undefined);
  const userUsageStatsUpsert = jest.fn().mockResolvedValue(undefined);
  const tx = {
    userUsageStats: { upsert: userUsageStatsUpsert },
    seedUsage: { upsert: seedUsageUpsert },
  };
  const prisma = {
    $transaction: jest.fn((fn: (tx: unknown) => unknown) => fn(tx)),
    userUsageStats: { findUnique: jest.fn().mockResolvedValue(null) },
    seedUsage: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
    ...overrides,
  } as unknown as PrismaService;
  return { prisma, seedUsageUpsert, userUsageStatsUpsert };
}

describe('PrismaUsageStatsRepository.recordMix', () => {
  it('persists the identifier, name and counters without provider artwork', async () => {
    const { prisma, seedUsageUpsert, userUsageStatsUpsert } = makePrisma();
    const repo = new PrismaUsageStatsRepository(prisma);

    await repo.recordMix({
      userId: 'user-1',
      kind: 'artist',
      seeds: [{ kind: 'artist', seedKey: 'artist-1', name: 'Sade' }],
    });

    const [{ create, update }] = seedUsageUpsert.mock.calls[0] as [
      { create: object; update: object },
    ];
    expect(create).toEqual({
      userId: 'user-1',
      kind: 'ARTIST',
      seedKey: 'artist-1',
      name: 'Sade',
      useCount: 1,
      lastUsedAt: expect.any(Date) as Date,
    });
    expect(update).toEqual({
      name: 'Sade',
      useCount: { increment: 1 },
      lastUsedAt: expect.any(Date) as Date,
    });
    expect(userUsageStatsUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: { artistMixCount: { increment: 1 } },
      }),
    );
  });
});

describe('PrismaUsageStatsRepository.getStats', () => {
  it('returns counters and ranked seeds from stored data alone', async () => {
    const { prisma } = makePrisma({
      userUsageStats: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ artistMixCount: 3, genreMixCount: 1 }),
      },
      seedUsage: {
        count: jest.fn().mockResolvedValue(1),
        findMany: jest
          .fn()
          .mockResolvedValueOnce([
            {
              seedKey: 'artist-1',
              name: 'Sade',
              useCount: 2,
              lastUsedAt: new Date('2026-01-01T00:00:00.000Z'),
            },
          ])
          .mockResolvedValueOnce([]),
      },
    });

    const stats = await new PrismaUsageStatsRepository(prisma).getStats(
      'user-1',
    );

    expect(stats).toMatchObject({
      artistMixCount: 3,
      genreMixCount: 1,
      topArtists: [
        {
          seedKey: 'artist-1',
          name: 'Sade',
          useCount: 2,
          lastUsedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    expect(stats.topArtists[0]).not.toHaveProperty('imageUrl');
  });
});
