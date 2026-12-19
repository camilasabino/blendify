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
      });
      expect(
        parseDeleteAccountCommand(['--account-id=user-1', '--dry-run']),
      ).toEqual({ selector: { accountId: 'user-1' } });
    });

    it.each([
      ['none', { status: 'none' }],
      [
        'authorized:2026-12-10T10:00:00.000Z',
        {
          status: 'authorized',
          since: new Date('2026-12-10T10:00:00.000Z'),
        },
      ],
      [
        'rejected:2026-12-11T08:30:00.500Z',
        { status: 'rejected', since: new Date('2026-12-11T08:30:00.500Z') },
      ],
    ])('confirms against the authorization %s', (value, expected) => {
      expect(
        parseDeleteAccountCommand([
          '--account-id=user-1',
          '--confirm',
          `--authorization=${value}`,
        ]),
      ).toEqual({
        selector: { accountId: 'user-1' },
        deletion: { expected },
      });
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
      [['--spotify-id=a', '--confirm']],
      [['--spotify-id=a', '--authorization=none']],
      [['--spotify-id=a', '--confirm', '--authorization=yesterday']],
      [
        [
          '--spotify-id=a',
          '--confirm',
          '--authorization=authorized:2026-12-10',
        ],
      ],
      [['--spotify-id=a', '--confirm', '--authorization=authorized:']],
      [
        [
          '--spotify-id=a',
          '--confirm',
          '--authorization=none',
          '--authorization=none',
        ],
      ],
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
      runDeleteAccountCommand(
        ['--spotify-id=listener', '--confirm', '--authorization=none'],
        { ...ENVIRONMENT, [name]: ' ' },
      ),
    ).rejects.toThrow('are required; nothing was deleted');
  });
});
