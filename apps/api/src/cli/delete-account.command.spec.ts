import {
  AccountDeletionRefusedError,
  parseDeleteAccountCommand,
  runDeleteAccountCommand,
} from './delete-account.command';

const ENVIRONMENT = {
  DATABASE_URL: 'postgresql://user:password@127.0.0.1:1/melofuse',
  REDIS_URL: 'redis://127.0.0.1:1',
  SPOTIFY_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
};

describe('delete-account command', () => {
  describe('arguments', () => {
    it('is a dry run unless confirmation is explicit', () => {
      expect(parseDeleteAccountCommand(['--spotify-id=listener'])).toEqual({
        selector: { spotifyId: 'listener' },
        confirm: false,
      });
      expect(
        parseDeleteAccountCommand(['--account-id=user-1', '--dry-run']),
      ).toEqual({ selector: { accountId: 'user-1' }, confirm: false });
      expect(
        parseDeleteAccountCommand(['--account-id=user-1', '--confirm']),
      ).toEqual({ selector: { accountId: 'user-1' }, confirm: true });
    });

    it.each([
      [[]],
      [['--confirm']],
      [['--spotify-id=', '--confirm']],
      [['--spotify-id=two words']],
      [['--spotify-id', 'listener']],
      [['--display-name=Listener', '--confirm']],
      [['--spotify-id=a', '--spotify-id=b', '--confirm']],
      [['--spotify-id=a', '--account-id=b', '--confirm']],
      [['--spotify-id=a', '--dry-run', '--confirm']],
      [['--spotify-id=a', '--confirm', '--confirm']],
      [['--spotify-id=a', '--confirm', '--force']],
    ])('refuses %j', (argv) => {
      expect(() => parseDeleteAccountCommand(argv)).toThrow(
        AccountDeletionRefusedError,
      );
    });
  });

  it.each([
    'DATABASE_URL',
    'REDIS_URL',
    'SPOTIFY_TOKEN_ENCRYPTION_KEY',
  ] as const)('refuses to run without %s', async (name) => {
    await expect(
      runDeleteAccountCommand(['--spotify-id=listener', '--confirm'], {
        ...ENVIRONMENT,
        [name]: ' ',
      }),
    ).rejects.toThrow('are required; nothing was deleted');
  });
});
