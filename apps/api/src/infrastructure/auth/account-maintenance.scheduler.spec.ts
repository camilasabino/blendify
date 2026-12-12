import { Logger } from '@nestjs/common';
import type { MaintainSpotifyAuthorizationsUseCase } from '@/application/use-cases/maintain-spotify-authorizations.use-case';
import type { PurgeExpiredAccountDeletionsUseCase } from '@/application/use-cases/purge-expired-account-deletions.use-case';
import {
  AccountMaintenanceScheduler,
  FIRST_RUN_DELAY_MS,
  RUN_INTERVAL_MS,
} from './account-maintenance.scheduler';

// The delay must outlast the deployment health check (120 s in .railway/railway.ts).
const HEALTHCHECK_TIMEOUT_MS = 120_000;

let errorLog: jest.SpyInstance;

describe('AccountMaintenanceScheduler', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  function setup(execute: () => Promise<void> = () => Promise.resolve()) {
    const run = jest.fn(execute);
    const purge = jest.fn(() => Promise.resolve());
    const scheduler = new AccountMaintenanceScheduler(
      { execute: run } as unknown as MaintainSpotifyAuthorizationsUseCase,
      { execute: purge } as unknown as PurgeExpiredAccountDeletionsUseCase,
    );
    return { run, purge, scheduler };
  }

  it('waits longer than the health check before the first run, then repeats hourly', async () => {
    const { run, scheduler } = setup();
    expect(FIRST_RUN_DELAY_MS).toBeGreaterThan(HEALTHCHECK_TIMEOUT_MS);

    scheduler.onApplicationBootstrap();
    await jest.advanceTimersByTimeAsync(FIRST_RUN_DELAY_MS - 1);
    expect(run).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(RUN_INTERVAL_MS);
    expect(run).toHaveBeenCalledTimes(2);
    scheduler.onModuleDestroy();
  });

  it('never overlaps two runs', async () => {
    let release!: () => void;
    const { run, scheduler } = setup();
    run.mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve)),
    );

    const first = scheduler.tick();
    await scheduler.tick();
    expect(run).toHaveBeenCalledTimes(1);

    release();
    await first;
    await scheduler.tick();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('keeps its schedule after a failed run', async () => {
    const { run, scheduler } = setup();
    run.mockRejectedValueOnce(new Error('boom'));
    scheduler.onApplicationBootstrap();

    await jest.advanceTimersByTimeAsync(FIRST_RUN_DELAY_MS);
    await jest.advanceTimersByTimeAsync(RUN_INTERVAL_MS);

    expect(run).toHaveBeenCalledTimes(2);
    expect(errorLog).toHaveBeenCalledWith(
      JSON.stringify({
        event: 'spotify.maintenance.crashed',
        errorName: 'Error',
      }),
    );
    scheduler.onModuleDestroy();
  });

  it('purges expired deletion markers on every run, even when Spotify maintenance crashes', async () => {
    const { run, purge, scheduler } = setup();
    run.mockRejectedValueOnce(new Error('boom'));

    await scheduler.tick();
    await scheduler.tick();

    expect(purge).toHaveBeenCalledTimes(2);
  });

  it('keeps Spotify maintenance and the schedule when the purge crashes', async () => {
    const { run, purge, scheduler } = setup();
    purge.mockRejectedValueOnce(new Error('boom'));

    await scheduler.tick();
    await scheduler.tick();

    expect(run).toHaveBeenCalledTimes(2);
    expect(errorLog).toHaveBeenCalledWith(
      JSON.stringify({
        event: 'account_deletions.purge.crashed',
        errorName: 'Error',
      }),
    );
  });

  it('stops scheduling when the module shuts down', async () => {
    const { run, scheduler } = setup();
    scheduler.onApplicationBootstrap();
    scheduler.onModuleDestroy();

    await jest.advanceTimersByTimeAsync(FIRST_RUN_DELAY_MS + RUN_INTERVAL_MS);

    expect(run).not.toHaveBeenCalled();
  });
});
