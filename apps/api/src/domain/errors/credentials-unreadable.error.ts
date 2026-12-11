export class CredentialsUnreadableError extends Error {
  constructor() {
    super('Stored Spotify credentials could not be decrypted');
    this.name = 'CredentialsUnreadableError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
