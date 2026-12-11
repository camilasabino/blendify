import { SpotifyAccessPolicy } from './spotify-access.policy';

const listed = { spotifyId: 'listed' };
const other = { spotifyId: 'other' };

describe('SpotifyAccessPolicy', () => {
  it.each([null, listed, other])('lets %p in when access is public', (user) => {
    expect(new SpotifyAccessPolicy(true, new Set()).allows(user)).toBe(true);
  });

  it('lets in only listed accounts when access is private', () => {
    const policy = new SpotifyAccessPolicy(false, new Set(['listed']));

    expect(policy.allows(listed)).toBe(true);
    expect(policy.allows(other)).toBe(false);
    expect(policy.allows(null)).toBe(false);
  });

  it('lets nobody in when the allowlist is empty', () => {
    expect(new SpotifyAccessPolicy(false, new Set()).allows(listed)).toBe(
      false,
    );
  });
});
