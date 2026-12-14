export class InvalidProviderResponseError extends Error {
  readonly category = 'invalid_response' as const;

  constructor(operation: string) {
    super(`Spotify ${operation} returned a response Blendify could not use.`);
    this.name = 'InvalidProviderResponseError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
