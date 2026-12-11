import { Module } from '@nestjs/common';
import { DeleteAccountUseCase } from '@/application/use-cases/delete-account.use-case';
import { MaintainSpotifyAuthorizationsUseCase } from '@/application/use-cases/maintain-spotify-authorizations.use-case';
import { SpotifyAuthorizationScheduler } from '@/infrastructure/auth/spotify-authorization.scheduler';
import { AccountController } from '@/presentation/controllers/account.controller';

@Module({
  controllers: [AccountController],
  providers: [
    DeleteAccountUseCase,
    MaintainSpotifyAuthorizationsUseCase,
    SpotifyAuthorizationScheduler,
  ],
})
export class AccountModule {}
