import { Module } from '@nestjs/common';
import { DeleteAccountUseCase } from '@/application/use-cases/delete-account.use-case';
import { MaintainSpotifyAuthorizationsUseCase } from '@/application/use-cases/maintain-spotify-authorizations.use-case';
import { PurgeExpiredAccountDeletionsUseCase } from '@/application/use-cases/purge-expired-account-deletions.use-case';
import { AccountMaintenanceScheduler } from '@/infrastructure/auth/account-maintenance.scheduler';
import { AccountController } from '@/presentation/controllers/account.controller';

@Module({
  controllers: [AccountController],
  providers: [
    DeleteAccountUseCase,
    MaintainSpotifyAuthorizationsUseCase,
    PurgeExpiredAccountDeletionsUseCase,
    AccountMaintenanceScheduler,
  ],
})
export class AccountModule {}
