import {
  parseMinimizeRejectedAccountsCommand,
  runMinimizeRejectedAccountsCommand,
} from './minimize-rejected-accounts.command';

describe('minimize-rejected-accounts command', () => {
  it.each([[[]], [['--dry-run']]])('is a dry run for %j', (argv) => {
    expect(parseMinimizeRejectedAccountsCommand(argv)).toEqual({
      confirm: false,
    });
  });

  it('writes only with an explicit confirmation', () => {
    expect(parseMinimizeRejectedAccountsCommand(['--confirm'])).toEqual({
      confirm: true,
    });
  });

  it.each([
    [['--dry-run', '--confirm']],
    [['--confirm', '--confirm']],
    [['--yes']],
    [['--confirm=true']],
  ])('refuses %j', (argv) => {
    expect(() => parseMinimizeRejectedAccountsCommand(argv)).toThrow('Usage');
  });

  it('refuses without a database', async () => {
    await expect(
      runMinimizeRejectedAccountsCommand(['--confirm'], {}),
    ).rejects.toThrow('DATABASE_URL is required; nothing was changed');
  });
});
