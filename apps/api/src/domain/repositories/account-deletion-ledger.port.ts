export const ACCOUNT_DELETION_LEDGER = 'ACCOUNT_DELETION_LEDGER' as const;

// Must stay above the 5-day maximum restorable backup age enforced by
// scripts/backup/restore-database.sh, or a purge could invalidate a restore.
export const ACCOUNT_DELETION_RETENTION_DAYS = 7;

export interface AccountDeletionLedgerPort {
  purgeOlderThan(retentionDays: number): Promise<number>;
  wasDeleted(userId: string): Promise<boolean>;
}
