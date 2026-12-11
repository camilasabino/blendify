import { DomainError } from './domain.error';

export class SpotifyAccessRestrictedError extends DomainError {
  constructor(readonly isAuthenticated: boolean) {
    super(
      'This feature requires a Spotify account authorized for Blendify.',
      'SPOTIFY_ACCESS_RESTRICTED',
    );
    this.name = 'SpotifyAccessRestrictedError';
  }
}
