import { randomBytes } from 'node:crypto';
import { parseTokenEncryptionKey } from '@/config/token-encryption.config';
import { CredentialsUnreadableError } from '@/domain/errors/credentials-unreadable.error';
import { TokenCipher, type TokenContext } from './token-cipher';

const key = randomBytes(32);
const context: TokenContext = { spotifyId: 'synthetic-user', field: 'refresh' };

describe('TokenCipher', () => {
  const cipher = new TokenCipher(key);

  it('round-trips a token without leaving it readable', () => {
    const stored = cipher.encrypt('synthetic-refresh-token', context);

    expect(stored.startsWith(cipher.currentPrefix)).toBe(true);
    expect(stored).not.toContain('synthetic-refresh-token');
    expect(cipher.decrypt(stored, context)).toBe('synthetic-refresh-token');
  });

  it('uses a new nonce for every encryption', () => {
    expect(cipher.encrypt('same', context)).not.toBe(
      cipher.encrypt('same', context),
    );
  });

  it.each([
    ['another account', { ...context, spotifyId: 'someone-else' }],
    ['the other credential field', { ...context, field: 'access' as const }],
  ])('refuses a ciphertext moved to %s', (_label, other) => {
    const stored = cipher.encrypt('token', context);

    expect(() => cipher.decrypt(stored, other)).toThrow(
      CredentialsUnreadableError,
    );
  });

  it.each([0, 2, 3, 4])('refuses a tampered part %i', (index) => {
    const parts = cipher.encrypt('token-value', context).split('.');
    parts[index] = index === 0 ? 'v1' : flip(parts[index]);
    if (index === 0) {
      parts[1] = '00000000';
    }

    expect(() => cipher.decrypt(parts.join('.'), context)).toThrow(
      CredentialsUnreadableError,
    );
  });

  it.each(['v1.', 'v1.abc', `${new TokenCipher(key).currentPrefix}a.b`])(
    'refuses the malformed value %s',
    (stored) => {
      expect(() => cipher.decrypt(stored, context)).toThrow(
        CredentialsUnreadableError,
      );
    },
  );

  it('refuses a truncated authentication tag', () => {
    const parts = cipher.encrypt('token', context).split('.');
    parts[4] = Buffer.from(parts[4], 'base64url')
      .subarray(0, 8)
      .toString('base64url');

    expect(() => cipher.decrypt(parts.join('.'), context)).toThrow(
      CredentialsUnreadableError,
    );
  });

  it('refuses another key', () => {
    const stored = cipher.encrypt('token', context);

    expect(() =>
      new TokenCipher(randomBytes(32)).decrypt(stored, context),
    ).toThrow(CredentialsUnreadableError);
  });

  it('reads the previous key during rotation and writes only the new one', () => {
    const stored = cipher.encrypt('token', context);
    const rotated = new TokenCipher(randomBytes(32), key);

    expect(rotated.decrypt(stored, context)).toBe('token');
    expect(
      rotated.encrypt('token', context).startsWith(cipher.currentPrefix),
    ).toBe(false);
  });

  it.each([
    ['a bare token', 'AQlegacy-plaintext'],
    ['an empty value', ''],
    ['a token that merely starts with the version', 'v1'],
    ['a different format version', 'v2.abcdef12.AAAA.AAAA.AAAA'],
    ['a truncated ciphertext', 'v1.abcdef12.AAAA'],
  ])('refuses %s instead of returning it', (_, stored) => {
    expect(() => cipher.decrypt(stored, context)).toThrow(
      CredentialsUnreadableError,
    );
  });
});

describe('parseTokenEncryptionKey', () => {
  it('accepts 32 base64 bytes', () => {
    expect(parseTokenEncryptionKey(` ${key.toString('base64')} `, 'K')).toEqual(
      key,
    );
  });

  it.each([
    undefined,
    '',
    'not base64 at all',
    randomBytes(16).toString('base64'),
    randomBytes(64).toString('base64'),
    `${key.toString('base64')}!`,
  ])('rejects %s without echoing it', (value) => {
    expect(() => parseTokenEncryptionKey(value, 'KEY_NAME')).toThrow(
      /^KEY_NAME must be 32 random bytes in base64 \(openssl rand -base64 32\)$/,
    );
  });
});

function flip(value: string): string {
  return (value.startsWith('A') ? 'B' : 'A') + value.slice(1);
}
