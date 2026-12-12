import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { MaintainSpotifyAuthorizationsUseCase } from '@/application/use-cases/maintain-spotify-authorizations.use-case';
import { PurgeExpiredAccountDeletionsUseCase } from '@/application/use-cases/purge-expired-account-deletions.use-case';

// Longer than the deployment health check, so a release that never receives
// traffic never rewrites credentials the serving release has to read.
export const FIRST_RUN_DELAY_MS = 5 * 60 * 1000;
export const RUN_INTERVAL_MS = 60 * 60 * 1000;

@Injectable()
export class AccountMaintenanceScheduler
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(AccountMaintenanceScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private stopped = false;

  constructor(
    private readonly maintain: MaintainSpotifyAuthorizationsUseCase,
    private readonly purgeDeletions: PurgeExpiredAccountDeletionsUseCase,
  ) {}

  onApplicationBootstrap(): void {
    this.schedule(FIRST_RUN_DELAY_MS);
  }

  onModuleDestroy(): void {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  async tick(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      await this.guarded('spotify.maintenance.crashed', () =>
        this.maintain.execute(),
      );
      await this.guarded('account_deletions.purge.crashed', () =>
        this.purgeDeletions.execute(),
      );
    } finally {
      this.running = false;
    }
  }

  private async guarded(
    crashEvent: string,
    run: () => Promise<void>,
  ): Promise<void> {
    try {
      await run();
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: crashEvent,
          errorName: error instanceof Error ? error.name : typeof error,
        }),
      );
    }
  }

  private schedule(delayMs: number): void {
    if (this.stopped) {
      return;
    }
    this.timer = setTimeout(() => {
      void this.tick().finally(() => this.schedule(RUN_INTERVAL_MS));
    }, delayMs).unref();
  }
}
