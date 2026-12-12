import { Logger } from '@nestjs/common';
import { ACCOUNT_DELETION_RETENTION_DAYS } from '@/domain/repositories/account-deletion-ledger.port';
import { PurgeExpiredAccountDeletionsUseCase } from './purge-expired-account-deletions.use-case';

describe('PurgeExpiredAccountDeletionsUseCase', () => {
  let log: jest.SpyInstance;

  beforeEach(() => {
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });
  afterEach(() => jest.restoreAllMocks());

  it('purges markers older than the retention period and logs only a count', async () => {
    const purgeOlderThan = jest.fn().mockResolvedValue(3);

    await new PurgeExpiredAccountDeletionsUseCase({
      purgeOlderThan,
    }).execute();

    expect(purgeOlderThan).toHaveBeenCalledWith(7);
    expect(ACCOUNT_DELETION_RETENTION_DAYS).toBe(7);
    expect(log).toHaveBeenCalledWith(
      JSON.stringify({ event: 'account_deletions.purged', purged: 3 }),
    );
  });

  it('stays quiet when nothing expired', async () => {
    await new PurgeExpiredAccountDeletionsUseCase({
      purgeOlderThan: jest.fn().mockResolvedValue(0),
    }).execute();

    expect(log).not.toHaveBeenCalled();
  });

  it('lets a ledger failure reach the scheduler', async () => {
    const failure = new Error('database unavailable');

    await expect(
      new PurgeExpiredAccountDeletionsUseCase({
        purgeOlderThan: jest.fn().mockRejectedValue(failure),
      }).execute(),
    ).rejects.toBe(failure);
  });
});
