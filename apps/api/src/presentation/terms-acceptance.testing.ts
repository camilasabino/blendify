import { TERMS_VERSION } from '@blendify/contracts';
import { RecordTermsAcceptanceUseCase } from '@/application/use-cases/record-terms-acceptance.use-case';
import { TermsAgreement } from '@/domain/terms/terms-agreement';
import { TermsAcceptanceCookie } from '@/infrastructure/auth/terms-acceptance-cookie';

export function termsAcceptanceProviders() {
  return [
    { provide: TermsAgreement, useValue: new TermsAgreement(TERMS_VERSION) },
    TermsAcceptanceCookie,
    RecordTermsAcceptanceUseCase,
  ];
}
