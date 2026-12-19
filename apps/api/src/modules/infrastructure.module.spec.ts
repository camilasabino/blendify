import 'reflect-metadata';
import { RedisCacheService } from '@/infrastructure/cache/redis-cache.service';
import { PrismaAccountDeletionLedgerRepository } from '@/infrastructure/persistence/prisma-account-deletion-ledger.repository';
import { InfrastructureModule } from './infrastructure.module';

interface CacheProvider {
  provide: unknown;
  inject: unknown[];
  useFactory: (...dependencies: unknown[]) => RedisCacheService;
}

describe('InfrastructureModule', () => {
  it('gives the cache the deletion ledger', async () => {
    const providers = Reflect.getMetadata(
      'providers',
      InfrastructureModule,
    ) as CacheProvider[];
    const provider = providers.find(
      (candidate) =>
        candidate.provide === RedisCacheService &&
        Boolean(candidate.useFactory),
    )!;
    const wasDeleted = jest.fn().mockResolvedValue(true);
    const cache = provider.useFactory(
      { readyClient: () => null },
      { get: () => 'test' },
      { wasDeleted },
    );

    await cache.setJson('melofuse:test:late', 1, 60_000, { owner: 'user-1' });

    expect(provider.inject).toContain(PrismaAccountDeletionLedgerRepository);
    await expect(cache.getJson('melofuse:test:late')).resolves.toBeNull();
  });
});
