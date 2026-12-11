import { Injectable } from '@nestjs/common';
import { SeedKind } from '@prisma/client';
import {
  UsageStatsRepositoryPort,
  type SeedUsageInput,
  type RankedSeedUsage,
  type UserUsageStatsSnapshot,
} from '@/domain/repositories/usage-stats.repository.port';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaUsageStatsRepository implements UsageStatsRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async recordMix(input: {
    userId: string;
    kind: 'artist' | 'genre';
    seeds: SeedUsageInput[];
  }): Promise<void> {
    const now = new Date();
    const seeds = dedupeSeeds(input.seeds);

    await this.prisma.$transaction(async (tx) => {
      await tx.userUsageStats.upsert({
        where: { userId: input.userId },
        create: {
          userId: input.userId,
          artistMixCount: input.kind === 'artist' ? 1 : 0,
          genreMixCount: input.kind === 'genre' ? 1 : 0,
        },
        update:
          input.kind === 'artist'
            ? { artistMixCount: { increment: 1 } }
            : { genreMixCount: { increment: 1 } },
      });

      for (const seed of seeds) {
        const kind = seed.kind === 'artist' ? SeedKind.ARTIST : SeedKind.GENRE;
        await tx.seedUsage.upsert({
          where: {
            userId_kind_seedKey: {
              userId: input.userId,
              kind,
              seedKey: seed.seedKey,
            },
          },
          create: {
            userId: input.userId,
            kind,
            seedKey: seed.seedKey,
            name: seed.name,
            useCount: 1,
            lastUsedAt: now,
          },
          update: {
            name: seed.name,
            useCount: { increment: 1 },
            lastUsedAt: now,
          },
        });
      }
    });
  }

  async getStats(
    userId: string,
    options: { topLimit?: number } = {},
  ): Promise<UserUsageStatsSnapshot> {
    const topLimit = Math.min(Math.max(options.topLimit ?? 10, 1), 40);

    const [counters, uniqueArtists, uniqueGenres, topArtists, topGenres] =
      await Promise.all([
        this.prisma.userUsageStats.findUnique({ where: { userId } }),
        this.prisma.seedUsage.count({
          where: { userId, kind: SeedKind.ARTIST },
        }),
        this.prisma.seedUsage.count({
          where: { userId, kind: SeedKind.GENRE },
        }),
        this.prisma.seedUsage.findMany({
          where: { userId, kind: SeedKind.ARTIST },
          orderBy: [{ useCount: 'desc' }, { name: 'asc' }],
          take: topLimit,
        }),
        this.prisma.seedUsage.findMany({
          where: { userId, kind: SeedKind.GENRE },
          orderBy: [{ useCount: 'desc' }, { name: 'asc' }],
          take: topLimit,
        }),
      ]);

    const artists = topArtists.map((row) => toRanked(row));
    const genres = topGenres.map((row) => toRanked(row));

    return {
      artistMixCount: counters?.artistMixCount ?? 0,
      genreMixCount: counters?.genreMixCount ?? 0,
      uniqueArtists,
      uniqueGenres,
      topArtists: artists,
      topGenres: genres,
    };
  }

  async resetStats(userId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.seedUsage.deleteMany({ where: { userId } }),
      this.prisma.userUsageStats.deleteMany({ where: { userId } }),
    ]);
  }
}

function toRanked(row: {
  seedKey: string;
  name: string;
  useCount: number;
  lastUsedAt: Date;
}): RankedSeedUsage {
  return {
    seedKey: row.seedKey,
    name: row.name,
    useCount: row.useCount,
    lastUsedAt: row.lastUsedAt.toISOString(),
  };
}

function dedupeSeeds(seeds: SeedUsageInput[]): SeedUsageInput[] {
  const seen = new Set<string>();
  const out: SeedUsageInput[] = [];
  for (const seed of seeds) {
    const key = `${seed.kind}:${seed.seedKey}`;
    if (!seed.seedKey.trim() || !seed.name.trim() || seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push({
      kind: seed.kind,
      seedKey: seed.seedKey.trim(),
      name: seed.name.trim(),
    });
  }
  return out;
}
