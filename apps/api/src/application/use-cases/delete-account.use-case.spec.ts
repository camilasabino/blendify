import { Logger } from '@nestjs/common';
import type { UserRepositoryPort } from '@/domain/repositories/user.repository.port';
import { DeleteAccountUseCase } from './delete-account.use-case';

function setup(options: { deleted?: boolean; purge?: jest.Mock } = {}) {
  const deleteById = jest.fn().mockResolvedValue(options.deleted ?? true);
  const purgeOwner = options.purge ?? jest.fn().mockResolvedValue(undefined);
  const useCase = new DeleteAccountUseCase(
    { deleteById } as unknown as UserRepositoryPort,
    { purgeOwner },
  );
  return { useCase, deleteById, purgeOwner };
}

let warnLog: jest.SpyInstance;

describe('DeleteAccountUseCase', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    warnLog = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('deletes the account and its private cache entries, and nothing else', async () => {
    const { useCase, deleteById, purgeOwner } = setup();

    await useCase.execute('user-1');

    expect(deleteById).toHaveBeenCalledWith('user-1');
    expect(purgeOwner).toHaveBeenCalledWith('user-1');
  });

  it('is idempotent: repeating it for an account already gone still succeeds', async () => {
    const { useCase, purgeOwner } = setup({ deleted: false });

    await expect(useCase.execute('user-1')).resolves.toBeUndefined();
    expect(purgeOwner).toHaveBeenCalledWith('user-1');
  });

  it('propagates persistence failures instead of reporting success', async () => {
    const { useCase, deleteById, purgeOwner } = setup();
    deleteById.mockRejectedValue(new Error('db down'));

    await expect(useCase.execute('user-1')).rejects.toThrow('db down');
    expect(purgeOwner).not.toHaveBeenCalled();
  });

  it('purges nothing when the authorization is no longer the expected one', async () => {
    const purgeOwner = jest.fn();
    const useCase = new DeleteAccountUseCase(
      {
        deleteIfAuthorizationIs: jest.fn().mockResolvedValue(false),
      } as unknown as UserRepositoryPort,
      { purgeOwner },
    );

    await expect(
      useCase.executeIfAuthorizationIs('user-1', { status: 'none' }),
    ).resolves.toBe(false);
    expect(purgeOwner).not.toHaveBeenCalled();
  });

  it('still deletes when the cache is unavailable', async () => {
    const { useCase } = setup({
      purge: jest.fn().mockRejectedValue(new Error('redis down')),
    });

    await expect(useCase.execute('user-1')).resolves.toBeUndefined();
    expect(warnLog).toHaveBeenCalledWith(
      JSON.stringify({ event: 'account.cache_purge_failed' }),
    );
  });
});
