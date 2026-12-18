import { lastFmPurgeTargets, parseLastFmPurgeCommand } from './lastfm-purge';

describe('lastfm purge command', () => {
  const enabled = {};
  const disabled = { LASTFM_ENABLED: 'false' };

  it.each([
    [[]],
    [['--scope=termination']],
    [['--dry-run']],
    [['--scope=all', '--dry-run']],
    [['--scope=images', '--dry-run', '--confirm']],
  ])('refuses the arguments %j', (argv) => {
    expect(() => parseLastFmPurgeCommand(argv, disabled)).toThrow(/Usage/);
  });

  it('refuses to purge for termination while Last.fm is enabled', () => {
    expect(() =>
      parseLastFmPurgeCommand(['--scope=termination', '--confirm'], enabled),
    ).toThrow(/still enabled/);
    expect(
      parseLastFmPurgeCommand(['--scope=termination', '--confirm'], disabled),
    ).toEqual({ scope: 'termination', dryRun: false });
  });

  it('allows inspecting and removing the image namespaces while enabled', () => {
    expect(
      parseLastFmPurgeCommand(['--scope=termination', '--dry-run'], enabled),
    ).toEqual({ scope: 'termination', dryRun: true });
    expect(
      parseLastFmPurgeCommand(['--scope=images', '--confirm'], enabled),
    ).toEqual({ scope: 'images', dryRun: false });
  });

  it('lists only the namespaces that hold Last.fm data', () => {
    expect(lastFmPurgeTargets('images').map(({ match }) => match)).toEqual([
      'melofuse:lastfm:similar-v3:*',
      'melofuse:lastfm:similar-tracks-v4:*',
      'melofuse:lastfm:tag-artists:*',
    ]);
    expect(lastFmPurgeTargets('termination').map(({ match }) => match)).toEqual(
      [
        'melofuse:lastfm:*',
        'melofuse:lastfm-cache-index:*',
        'melofuse:preview:spotify:v1:*',
        'melofuse:ai:session:*',
      ],
    );
  });
});
