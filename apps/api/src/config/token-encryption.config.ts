export const TOKEN_ENCRYPTION_KEY = 'SPOTIFY_TOKEN_ENCRYPTION_KEY';
export const TOKEN_ENCRYPTION_PREVIOUS_KEY =
  'SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY';

const KEY_BYTES = 32;

export function parseTokenEncryptionKey(
  value: string | undefined,
  name: string,
): Buffer {
  const encoded = value?.trim() ?? '';
  const key = Buffer.from(encoded, 'base64');
  if (key.length !== KEY_BYTES || key.toString('base64') !== encoded) {
    throw new Error(
      `${name} must be ${KEY_BYTES} random bytes in base64 (openssl rand -base64 ${KEY_BYTES})`,
    );
  }
  return key;
}
