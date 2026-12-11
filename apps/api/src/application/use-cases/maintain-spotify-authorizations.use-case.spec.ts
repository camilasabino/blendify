import { Logger } from '@nestjs/common';
import type {
  AuthorizationCheck,
  SpotifyAuthorizationValidatorPort,
} from '@/domain/repositories/spotify-authorization.validator.port';
import { InMemorySpotifyCredentialRepository } from '@/infrastructure/persistence/in-memory-spotify-credential.repository.testing';
import {
  AUTHORIZATION_CHECK_INTERVAL_MS,
  MAINTENANCE_BATCH_SIZE,
  MaintainSpotifyAuthorizationsUseCase,
} from './maintain-spotify-authorizations.use-case';

const NOW = new Date('2027-01-10T12:00:00Z');
const HOUR_MS = 3_600_000;

function setup(check: (userId: string) => AuthorizationCheck) {
  const credentials = new InMemorySpotifyCredentialRepository();
  const validate = jest.fn((userId: string, _checkedBefore: Date) =>
    Promise.resolve(check(userId)),
  );
  const validator: SpotifyAuthorizationValidatorPort = { validate };
  return {
    credentials,
    validate,
    useCase: new MaintainSpotifyAuthorizationsUseCase(credentials, validator),
  };
}

let errorLog: jest.SpyInstance;

describe('MaintainSpotifyAuthorizationsUseCase', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    errorLog = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('checks only accounts that were not verified during the last day', async () => {
    const { credentials, validate, useCase } = setup(() => ({
      status: 'valid',
    }));
    credentials.connect('never-checked');
    credentials.connect('stale', {
      checkedAt: new Date(NOW.getTime() - 25 * HOUR_MS),
    });
    credentials.connect('recent', {
      checkedAt: new Date(NOW.getTime() - HOUR_MS),
    });
    credentials.connect('disconnected', {
      accessToken: null,
      refreshToken: null,
    });

    await useCase.execute(NOW);

    expect(validate.mock.calls.map(([userId]) => userId).sort()).toEqual([
      'never-checked',
      'stale',
    ]);
    expect(validate.mock.calls[0][1]).toEqual(
      new Date(NOW.getTime() - AUTHORIZATION_CHECK_INTERVAL_MS),
    );
  });

  it('bounds the work of one run', async () => {
    const { credentials, validate, useCase } = setup(() => ({
      status: 'valid',
    }));
    for (let i = 0; i < MAINTENANCE_BATCH_SIZE + 10; i += 1) {
      credentials.connect(`user-${i}`);
    }

    await useCase.execute(NOW);

    expect(validate).toHaveBeenCalledTimes(MAINTENANCE_BATCH_SIZE);
  });

  it('stops and pauses validation when Spotify rate limits the token endpoint', async () => {
    const { credentials, validate, useCase } = setup(() => ({
      status: 'rate_limited',
      retryAfterSeconds: 600,
    }));
    credentials.connect('user-1');
    credentials.connect('user-2');

    await useCase.execute(NOW);
    expect(validate).toHaveBeenCalledTimes(1);

    await useCase.execute(new Date(NOW.getTime() + 5 * 60_000));
    expect(validate).toHaveBeenCalledTimes(1);

    await useCase.execute(new Date(NOW.getTime() + 11 * 60_000));
    expect(validate).toHaveBeenCalledTimes(2);
  });

  it('keeps going after an unavailable provider and retries on the next run', async () => {
    const { credentials, validate, useCase } = setup((userId) => ({
      status: userId === 'user-1' ? 'unavailable' : 'valid',
    }));
    credentials.connect('user-1');
    credentials.connect('user-2');

    await useCase.execute(NOW);

    expect(validate).toHaveBeenCalledTimes(2);
    expect(credentials.rows.get('user-1')?.refreshToken).toBe('refresh-1');
  });

  it('keeps accounts that Spotify rejected, however long ago, and never re-checks them', async () => {
    const { credentials, validate, useCase } = setup(() => ({
      status: 'valid',
    }));
    credentials.connect('rejected-long-ago', {
      accessToken: null,
      refreshToken: null,
      rejectedAt: new Date(NOW.getTime() - 400 * 24 * HOUR_MS),
    });

    await useCase.execute(NOW);

    expect(credentials.rows.has('rejected-long-ago')).toBe(true);
    expect(validate).not.toHaveBeenCalled();
  });

  it('runs every step even when one of them fails', async () => {
    const { credentials, validate, useCase } = setup(() => ({
      status: 'valid',
    }));
    jest
      .spyOn(credentials, 'reencryptOutdated')
      .mockRejectedValue(new Error('database unavailable'));
    credentials.connect('user-1');

    await expect(useCase.execute(NOW)).resolves.toBeUndefined();

    expect(validate).toHaveBeenCalledTimes(1);
    expect(errorLog).toHaveBeenCalledWith(
      JSON.stringify({
        event: 'spotify.maintenance.failed',
        step: 'reencrypt',
        errorName: 'Error',
      }),
    );
  });
});
