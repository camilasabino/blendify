export class TermsAgreement {
  constructor(readonly currentVersion: string) {}

  isAcceptedBy(version: string | null | undefined): boolean {
    return version === this.currentVersion;
  }
}
