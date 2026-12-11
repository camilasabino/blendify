import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TERMS_VERSION } from '@blendify/contracts';
import { RecordTermsAcceptanceUseCase } from '@/application/use-cases/record-terms-acceptance.use-case';
import { TermsAgreement } from '@/domain/terms/terms-agreement';
import { TermsAcceptanceCookie } from '@/infrastructure/auth/terms-acceptance-cookie';
import { TermsController } from '@/presentation/controllers/terms.controller';
import { TermsAcceptanceGuard } from '@/presentation/guards/terms-acceptance.guard';

@Global()
@Module({
  controllers: [TermsController],
  providers: [
    { provide: TermsAgreement, useValue: new TermsAgreement(TERMS_VERSION) },
    TermsAcceptanceCookie,
    RecordTermsAcceptanceUseCase,
    { provide: APP_GUARD, useClass: TermsAcceptanceGuard },
  ],
  exports: [
    TermsAgreement,
    TermsAcceptanceCookie,
    RecordTermsAcceptanceUseCase,
  ],
})
export class TermsModule {}
