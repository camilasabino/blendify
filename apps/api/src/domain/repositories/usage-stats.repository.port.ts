import type { UserUsageStats } from '@melofuse/contracts';

export const USAGE_STATS_REPOSITORY = 'USAGE_STATS_REPOSITORY' as const;

type SeedUsageKind = 'artist' | 'genre';

export type SeedUsageInput = {
  kind: SeedUsageKind;
  seedKey: string;
  name: string;
};

export type { RankedSeedUsage } from '@melofuse/contracts';
export type UserUsageStatsSnapshot = UserUsageStats;

export interface UsageStatsRepositoryPort {
  recordMix(input: {
    userId: string;
    kind: SeedUsageKind;
    seeds: SeedUsageInput[];
  }): Promise<void>;

  getStats(
    userId: string,
    options?: { topLimit?: number },
  ): Promise<UserUsageStatsSnapshot>;

  resetStats(userId: string): Promise<void>;
}
