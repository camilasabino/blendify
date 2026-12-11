import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  USER_DATA_CACHE,
  type UserDataCachePort,
} from '@/domain/repositories/user-data-cache.port';
import {
  USER_REPOSITORY,
  type UserRepositoryPort,
} from '@/domain/repositories/user.repository.port';

@Injectable()
export class DeleteAccountUseCase {
  private readonly logger = new Logger(DeleteAccountUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepositoryPort,
    @Inject(USER_DATA_CACHE) private readonly cache: UserDataCachePort,
  ) {}

  async execute(userId: string): Promise<void> {
    if (await this.users.deleteById(userId)) {
      this.log('account.deleted');
    }
    await this.purge(userId);
  }

  // Cached entries expire on their own, so a cache outage never blocks deletion.
  private async purge(userId: string): Promise<void> {
    try {
      await this.cache.purgeOwner(userId);
    } catch {
      this.logger.warn(JSON.stringify({ event: 'account.cache_purge_failed' }));
    }
  }

  private log(event: string): void {
    this.logger.log(JSON.stringify({ event }));
  }
}
