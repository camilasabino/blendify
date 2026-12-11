import { DomainError } from './domain.error';

export class TermsAcceptanceRequiredError extends DomainError {
  constructor(version?: string) {
    super(
      'The current Terms of Use must be accepted to use this feature.',
      'TERMS_ACCEPTANCE_REQUIRED',
      version === undefined ? undefined : { version },
    );
    this.name = 'TermsAcceptanceRequiredError';
  }
}

export class TermsVersionMismatchError extends DomainError {
  constructor(currentVersion: string) {
    super(
      'The accepted Terms of Use version is not the current one.',
      'TERMS_VERSION_MISMATCH',
      { version: currentVersion },
    );
    this.name = 'TermsVersionMismatchError';
  }
}
