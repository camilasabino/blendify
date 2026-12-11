import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { CredentialsUnreadableError } from '@/domain/errors/credentials-unreadable.error';

const ALGORITHM = 'aes-256-gcm';
const FORMAT_VERSION = 'v1';
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const KEY_ID_LENGTH = 8;

export interface TokenContext {
  spotifyId: string;
  field: 'access' | 'refresh';
}

export class TokenCipher {
  private readonly currentKeyId: string;
  private readonly keys: ReadonlyMap<string, Buffer>;

  constructor(
    private readonly currentKey: Buffer,
    previousKey?: Buffer,
  ) {
    this.currentKeyId = keyId(currentKey);
    this.keys = new Map(
      [currentKey, ...(previousKey ? [previousKey] : [])].map((key) => [
        keyId(key),
        key,
      ]),
    );
  }

  get currentPrefix(): string {
    return `${FORMAT_VERSION}.${this.currentKeyId}.`;
  }

  encrypt(plaintext: string, context: TokenContext): string {
    const nonce = randomBytes(NONCE_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.currentKey, nonce, {
      authTagLength: TAG_BYTES,
    });
    cipher.setAAD(associatedData(context));
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    return (
      this.currentPrefix +
      [nonce, encrypted, cipher.getAuthTag()]
        .map((part) => part.toString('base64url'))
        .join('.')
    );
  }

  decrypt(stored: string, context: TokenContext): string {
    // Rows written before encryption hold the bare token. Remove this branch
    // once production reports none left (docs/deployment.md section 23).
    if (!stored.startsWith(`${FORMAT_VERSION}.`)) {
      return stored;
    }

    const [, id, ...parts] = stored.split('.');
    const key = this.keys.get(id);
    const [nonce, encrypted, tag] = parts.map((part) =>
      Buffer.from(part, 'base64url'),
    );
    if (
      !key ||
      parts.length !== 3 ||
      nonce.length !== NONCE_BYTES ||
      tag.length !== TAG_BYTES
    ) {
      throw new CredentialsUnreadableError();
    }

    try {
      const decipher = createDecipheriv(ALGORITHM, key, nonce, {
        authTagLength: TAG_BYTES,
      });
      decipher.setAAD(associatedData(context));
      decipher.setAuthTag(tag);
      return Buffer.concat([
        decipher.update(encrypted),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new CredentialsUnreadableError();
    }
  }
}

function keyId(key: Buffer): string {
  return createHash('sha256').update(key).digest('hex').slice(0, KEY_ID_LENGTH);
}

function associatedData({ spotifyId, field }: TokenContext): Buffer {
  return Buffer.from(
    `blendify:spotify-token:${FORMAT_VERSION}:${spotifyId}:${field}`,
    'utf8',
  );
}
