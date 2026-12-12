import { Injectable } from '@nestjs/common';
import type { AccountDeletionLedgerPort } from '@/domain/repositories/account-deletion-ledger.port';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaAccountDeletionLedgerRepository implements AccountDeletionLedgerPort {
  constructor(private readonly prisma: PrismaService) {}

  // The cutoff uses the database clock, the same one the deletion trigger
  // stamps markers with, so application clock skew can never expire one early.
  purgeOlderThan(retentionDays: number): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM "account_deletions"
      WHERE "deletedAt" < timezone('utc', clock_timestamp()) - make_interval(days => ${retentionDays}::int)`;
  }
}
