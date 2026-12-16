import { DomainError } from './domain.error';

export class SpotifyAccessRestrictedError extends DomainError {
  constructor(readonly isAuthenticated: boolean) {
    super(
      'This feature requires a Spotify account authorized for Melofuse.',
      'SPOTIFY_ACCESS_RESTRICTED',
    );
    this.name = 'SpotifyAccessRestrictedError';
  }
}
