import { validateEnvironment } from './production-environment';

const PRODUCTION = {
  NODE_ENV: 'production',
  FRONTEND_URL: 'https://melofuse.example.dev',
  DATABASE_URL: 'postgresql://user:pass@db.internal:5432/melofuse',
  REDIS_URL: 'redis://default:pass@redis.internal:6379',
  JWT_SECRET: 'a'.repeat(48),
  SPOTIFY_CLIENT_ID: 'client-id',
  SPOTIFY_CLIENT_SECRET: 'client-secret',
  SPOTIFY_REDIRECT_URI:
    'https://api.melofuse.example.dev/api/auth/spotify/callback',
  SPOTIFY_SCOPES: 'playlist-read-private',
  SPOTIFY_CATALOG_MARKET: 'AR',
  LASTFM_API_KEY: 'lastfm-key',
  TRUST_PROXY: '1',
  CLIENT_IP_SOURCE: 'railway-x-forwarded-for',
  SPOTIFY_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
};

function expectInvalid(
  overrides: Record<string, string | undefined>,
  message: string,
): void {
  const env: Record<string, unknown> = { ...PRODUCTION, ...overrides };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete env[key];
    }
  }
  expect(() => validateEnvironment(env)).toThrow(message);
}

describe('validateEnvironment', () => {
  it('accepts a complete production environment', () => {
    expect(validateEnvironment(PRODUCTION)).toEqual(PRODUCTION);
  });

  it('does not enforce production rules outside production', () => {
    const env = { NODE_ENV: 'development', TRUST_PROXY: 'false' };
    expect(validateEnvironment(env)).toBe(env);
  });

  it.each([
    'FRONTEND_URL',
    'DATABASE_URL',
    'REDIS_URL',
    'JWT_SECRET',
    'SPOTIFY_CLIENT_ID',
    'SPOTIFY_CLIENT_SECRET',
    'SPOTIFY_REDIRECT_URI',
    'SPOTIFY_SCOPES',
    'SPOTIFY_CATALOG_MARKET',
    'LASTFM_API_KEY',
    'TRUST_PROXY',
    'CLIENT_IP_SOURCE',
  ])('requires %s', (name) => {
    expectInvalid({ [name]: undefined }, `${name} is required`);
    expectInvalid({ [name]: '  ' }, `${name} is required`);
  });

  it('starts without a Last.fm key when Last.fm is switched off', () => {
    const env: Record<string, unknown> = {
      ...PRODUCTION,
      LASTFM_ENABLED: 'false',
    };
    delete env.LASTFM_API_KEY;

    expect(validateEnvironment(env)).toBe(env);
  });

  it.each(['0', 'off', 'FALSE'])('rejects LASTFM_ENABLED=%s', (value) => {
    expectInvalid(
      { LASTFM_ENABLED: value },
      'LASTFM_ENABLED must be "true" or "false"',
    );
  });

  it.each([
    'http://melofuse.example.dev',
    'https://melofuse.example.dev/',
    'https://melofuse.example.dev/create',
    'https://melofuse.example.dev?x=1',
    'melofuse.example.dev',
  ])('rejects FRONTEND_URL %s', (value) => {
    expectInvalid({ FRONTEND_URL: value }, 'FRONTEND_URL must be an https');
  });

  it('rejects a non-https Spotify redirect URI', () => {
    expectInvalid(
      {
        SPOTIFY_REDIRECT_URI: 'http://127.0.0.1:3000/api/auth/spotify/callback',
      },
      'SPOTIFY_REDIRECT_URI must be an https URL',
    );
  });

  it.each(['short-secret', 'change-me-to-a-long-random-secret-in-production'])(
    'rejects JWT_SECRET %s',
    (value) => {
      expectInvalid({ JWT_SECRET: value }, 'JWT_SECRET must be a random value');
    },
  );

  it.each(['false', '0'])('rejects TRUST_PROXY=%s', (value) => {
    expectInvalid(
      { TRUST_PROXY: value },
      'TRUST_PROXY must describe the production proxy chain',
    );
  });

  it('reports an invalid TRUST_PROXY value', () => {
    expectInvalid({ TRUST_PROXY: 'true' }, 'TRUST_PROXY=true is not allowed');
  });

  it('rejects an unsupported CLIENT_IP_SOURCE', () => {
    expectInvalid(
      { CLIENT_IP_SOURCE: 'x-real-ip' },
      'Invalid CLIENT_IP_SOURCE "x-real-ip"',
    );
  });

  describe('AI service', () => {
    const AI_SERVICE = {
      AI_SERVICE_URL: 'http://ai.railway.internal:8080',
      AI_SERVICE_TOKEN: 't'.repeat(32),
    };

    it('keeps the AI service optional in production', () => {
      expect(validateEnvironment(PRODUCTION)).toEqual(PRODUCTION);
    });

    it('accepts a private-network URL with a long service token', () => {
      const env = { ...PRODUCTION, ...AI_SERVICE };
      expect(validateEnvironment(env)).toEqual(env);
    });

    it('requires a long service token when the AI service URL is set', () => {
      expectInvalid(
        { ...AI_SERVICE, AI_SERVICE_TOKEN: undefined },
        'AI_SERVICE_TOKEN must be a random value of at least 32 characters',
      );
      expectInvalid(
        { ...AI_SERVICE, AI_SERVICE_TOKEN: 'short' },
        'AI_SERVICE_TOKEN must be a random value of at least 32 characters',
      );
    });

    it.each(['not a url', 'ftp://ai.internal', 'http://user:pass@ai.internal'])(
      'rejects AI_SERVICE_URL %s',
      (url) => {
        expectInvalid(
          { ...AI_SERVICE, AI_SERVICE_URL: url },
          'AI_SERVICE_URL must be an http(s) URL without credentials',
        );
      },
    );
  });

  describe('Spotify token encryption', () => {
    const KEY_ERROR = 'must be 32 random bytes in base64';

    it('requires the key', () => {
      const { SPOTIFY_TOKEN_ENCRYPTION_KEY: _omitted, ...rest } = PRODUCTION;

      expect(() => validateEnvironment(rest)).toThrow(KEY_ERROR);
    });

    it.each([
      ['not base64', 'not a key'],
      ['too short', Buffer.alloc(16, 1).toString('base64')],
      ['too long', Buffer.alloc(48, 1).toString('base64')],
    ])('rejects a key that is %s without echoing it', (_label, key) => {
      expectInvalid({ SPOTIFY_TOKEN_ENCRYPTION_KEY: key }, KEY_ERROR);
      try {
        validateEnvironment({
          ...PRODUCTION,
          SPOTIFY_TOKEN_ENCRYPTION_KEY: key,
        });
      } catch (error) {
        expect(String(error)).not.toContain(key);
      }
    });

    it('accepts a previous key for rotation', () => {
      const env = {
        ...PRODUCTION,
        SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY: Buffer.alloc(32, 9).toString(
          'base64',
        ),
      };

      expect(validateEnvironment(env)).toEqual(env);
    });

    it('rejects a malformed previous key', () => {
      expectInvalid(
        { SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY: 'short' },
        'SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY must be 32 random bytes',
      );
    });
  });
});
