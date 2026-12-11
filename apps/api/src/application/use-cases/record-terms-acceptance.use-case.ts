import { Inject, Injectable } from '@nestjs/common';
import { TermsVersionMismatchError } from '@/domain/errors/terms-acceptance.errors';
import {
  USER_REPOSITORY,
  type UserRepositoryPort,
} from '@/domain/repositories/user.repository.port';
import { TermsAgreement } from '@/domain/terms/terms-agreement';

@Injectable()
export class RecordTermsAcceptanceUseCase {
  constructor(
    private readonly agreement: TermsAgreement,
    @Inject(USER_REPOSITORY) private readonly users: UserRepositoryPort,
  ) {}

  async execute(
    userId: string,
    version: string,
    acceptedAt: Date = new Date(),
  ): Promise<void> {
    if (!this.agreement.isAcceptedBy(version)) {
      throw new TermsVersionMismatchError(this.agreement.currentVersion);
    }

    const user = await this.users.findById(userId);
    if (!user || this.agreement.isAcceptedBy(user.termsVersion)) {
      return;
    }

    await this.users.recordTermsAcceptance(userId, version, acceptedAt);
  }
}
