import { validateEnvironment } from './production-environment';
import {
  parseGuestSpotifyAccessEnabled,
  parseSpotifyAllowedUserIds,
} from './spotify-access.config';

describe('parseGuestSpotifyAccessEnabled', () => {
  it.each([
    [undefined, false],
    ['', false],
    ['false', false],
    [' FALSE ', false],
    ['true', true],
    ['True', true],
  ])('parses %p as %p', (raw, expected) => {
    expect(parseGuestSpotifyAccessEnabled(raw)).toBe(expected);
  });

  it.each(['1', 'yes', 'on', 'enabled'])('rejects %p', (raw) => {
    expect(() => parseGuestSpotifyAccessEnabled(raw)).toThrow(
      'GUEST_SPOTIFY_ACCESS_ENABLED',
    );
  });

  it('is rejected by production validation when invalid', () => {
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'production',
        GUEST_SPOTIFY_ACCESS_ENABLED: 'yes',
      }),
    ).toThrow('Invalid GUEST_SPOTIFY_ACCESS_ENABLED');
  });
});

describe('parseSpotifyAllowedUserIds', () => {
  it.each([undefined, '', ' , '])('reads %p as nobody', (raw) => {
    expect(parseSpotifyAllowedUserIds(raw).size).toBe(0);
  });

  it('trims a comma-separated list', () => {
    expect([...parseSpotifyAllowedUserIds(' one , two,')]).toEqual([
      'one',
      'two',
    ]);
  });
});
