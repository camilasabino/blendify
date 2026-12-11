import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { MaintainSpotifyAuthorizationsUseCase } from '@/application/use-cases/maintain-spotify-authorizations.use-case';

// Longer than the deployment health check, so a release that never receives
// traffic never rewrites credentials the serving release has to read.
export const FIRST_RUN_DELAY_MS = 5 * 60 * 1000;
export const RUN_INTERVAL_MS = 60 * 60 * 1000;

@Injectable()
export class SpotifyAuthorizationScheduler
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(SpotifyAuthorizationScheduler.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private stopped = false;

  constructor(
    private readonly maintain: MaintainSpotifyAuthorizationsUseCase,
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
      await this.maintain.execute();
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: 'spotify.maintenance.crashed',
          errorName: error instanceof Error ? error.name : typeof error,
        }),
      );
    } finally {
      this.running = false;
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
