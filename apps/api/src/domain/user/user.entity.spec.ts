import { User } from './user.entity';

describe('User', () => {
  describe('create', () => {
    it('creates a user with trimmed required fields', () => {
      const user = User.create({
        id: '  user-1  ',
        spotifyId: '  spotify-1  ',
        displayName: '  Camila  ',
      });

      expect(user.id).toBe('user-1');
      expect(user.spotifyId).toBe('spotify-1');
      expect(user.displayName).toBe('Camila');
      expect(user.imageUrl).toBeUndefined();
      expect(user.reconnectRequired).toBe(false);
    });

    it('trims optional imageUrl when provided', () => {
      const user = User.create({
        id: 'user-1',
        spotifyId: 'spotify-1',
        displayName: 'Camila',
        imageUrl: '  https://example.com/pic.png  ',
      });

      expect(user.imageUrl).toBe('https://example.com/pic.png');
    });

    it('treats a blank imageUrl as absent', () => {
      const user = User.create({
        id: 'user-1',
        spotifyId: 'spotify-1',
        displayName: 'Camila',
        imageUrl: '   ',
      });

      expect(user.imageUrl).toBeUndefined();
    });

    it('rejects a missing or blank id', () => {
      expect(() =>
        User.create({
          id: '   ',
          spotifyId: 'spotify-1',
          displayName: 'Camila',
        }),
      ).toThrow('User id is required');
    });

    it('rejects a missing or blank Spotify id', () => {
      expect(() =>
        User.create({ id: 'user-1', spotifyId: '   ', displayName: 'Camila' }),
      ).toThrow('User Spotify id is required');
    });

    it('accepts a profile without a name, as a rejected authorization leaves it', () => {
      const user = User.create({
        id: 'user-1',
        spotifyId: 'spotify-1',
        displayName: '   ',
      });

      expect(user.displayName).toBe('');
    });
  });
});
