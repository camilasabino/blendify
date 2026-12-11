import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  SPOTIFY_AUTHORIZATION_VALIDATOR,
  type SpotifyAuthorizationValidatorPort,
} from '@/domain/repositories/spotify-authorization.validator.port';
import {
  SPOTIFY_CREDENTIAL_REPOSITORY,
  type SpotifyCredentialRepositoryPort,
} from '@/domain/repositories/spotify-credential.repository.port';

export const AUTHORIZATION_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const MAINTENANCE_BATCH_SIZE = 25;
const DEFAULT_RATE_LIMIT_PAUSE_SECONDS = 60 * 60;

@Injectable()
export class MaintainSpotifyAuthorizationsUseCase {
  private readonly logger = new Logger(
    MaintainSpotifyAuthorizationsUseCase.name,
  );
  private validationPausedUntil = 0;

  constructor(
    @Inject(SPOTIFY_CREDENTIAL_REPOSITORY)
    private readonly credentials: SpotifyCredentialRepositoryPort,
    @Inject(SPOTIFY_AUTHORIZATION_VALIDATOR)
    private readonly validator: SpotifyAuthorizationValidatorPort,
  ) {}

  async execute(now: Date = new Date()): Promise<void> {
    await this.step('reencrypt', () => this.reencrypt());
    await this.step('validate', () => this.validateDue(now));
  }

  private async reencrypt(): Promise<void> {
    const result = await this.credentials.reencryptOutdated(
      MAINTENANCE_BATCH_SIZE,
    );
    if (result.reencrypted > 0 || result.unreadable > 0) {
      this.log('spotify.credentials.reencrypted', result);
    }
  }

  private async validateDue(now: Date): Promise<void> {
    if (now.getTime() < this.validationPausedUntil) {
      return;
    }
    const checkedBefore = new Date(
      now.getTime() - AUTHORIZATION_CHECK_INTERVAL_MS,
    );
    const due = await this.credentials.listDueForValidation(
      checkedBefore,
      MAINTENANCE_BATCH_SIZE,
    );
    const counts: Record<string, number> = {};
    for (const userId of due) {
      const check = await this.validator.validate(userId, checkedBefore);
      counts[check.status] = (counts[check.status] ?? 0) + 1;
      if (check.status === 'rate_limited') {
        const pause =
          check.retryAfterSeconds ?? DEFAULT_RATE_LIMIT_PAUSE_SECONDS;
        this.validationPausedUntil = now.getTime() + pause * 1000;
        break;
      }
    }
    if (due.length > 0) {
      this.log('spotify.authorization.checked', counts);
    }
  }

  private async step(name: string, run: () => Promise<void>): Promise<void> {
    try {
      await run();
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: 'spotify.maintenance.failed',
          step: name,
          errorName: error instanceof Error ? error.name : typeof error,
        }),
      );
    }
  }

  private log(event: string, fields: object): void {
    this.logger.log(JSON.stringify({ event, ...fields }));
  }
}
