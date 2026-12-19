import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  ACCOUNT_DELETION_LEDGER,
  ACCOUNT_DELETION_RETENTION_DAYS,
  type AccountDeletionLedgerPort,
} from '@/domain/repositories/account-deletion-ledger.port';

@Injectable()
export class PurgeExpiredAccountDeletionsUseCase {
  private readonly logger = new Logger(
    PurgeExpiredAccountDeletionsUseCase.name,
  );

  constructor(
    @Inject(ACCOUNT_DELETION_LEDGER)
    private readonly ledger: Pick<AccountDeletionLedgerPort, 'purgeOlderThan'>,
  ) {}

  async execute(): Promise<void> {
    const purged = await this.ledger.purgeOlderThan(
      ACCOUNT_DELETION_RETENTION_DAYS,
    );
    if (purged > 0) {
      this.logger.log(
        JSON.stringify({ event: 'account_deletions.purged', purged }),
      );
    }
  }
}
