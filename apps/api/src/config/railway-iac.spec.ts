import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInThisContext } from 'node:vm';
import ts from 'typescript';
import {
  parseGuestSpotifyAccessEnabled,
  SPOTIFY_ALLOWED_USER_IDS,
} from './spotify-access.config';

const REPOSITORY_ROOT = resolve(__dirname, '../../../..');

type Resource = {
  name?: string;
  variables?: Record<string, unknown>;
  source?: { checkSuites?: boolean | null };
  deploy?: {
    restartPolicyType?: string | null;
    restartPolicyMaxRetries?: number | null;
    limitOverride?: { containers?: { memoryBytes?: number | null } | null };
  };
};

function productionApiEnv(): Record<string, unknown> {
  const api = evaluateRailwayProject().resources.find(
    ({ name }) => name === 'api',
  );
  if (!api?.variables) {
    throw new Error('The api service is missing from .railway/railway.ts');
  }
  return api.variables;
}

function evaluateRailwayProject(): { resources: Resource[] } {
  const { outputText } = ts.transpileModule(
    readFileSync(resolve(REPOSITORY_ROOT, '.railway/railway.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  );
  const iac = { exports: {} as { default: () => { resources: Resource[] } } };
  const load = runInThisContext(
    `(function (require, module, exports) {${outputText}\n})`,
  ) as (...args: unknown[]) => void;
  load(require, iac, iac.exports);
  return iac.exports.default();
}

function literal(value: unknown): unknown {
  return typeof value === 'object' && value !== null && 'value' in value
    ? value.value
    : value;
}

describe('production infrastructure containment', () => {
  const resources = evaluateRailwayProject().resources;
  const env = productionApiEnv();
  const redisMemoryBytes = 512 * 1024 * 1024;

  it('does not declare Wait for CI on the GitHub sources', () => {
    for (const name of ['api', 'ai']) {
      const source = resources.find(
        (resource) => resource.name === name,
      )?.source;

      expect(source).toBeDefined();
      expect(source).not.toHaveProperty('checkSuites');
    }
  });

  it('keeps the Redis container memory cap in the graph', () => {
    const cache = resources.find((resource) => resource.name === 'redis');

    expect(cache?.deploy?.limitOverride?.containers?.memoryBytes).toBe(
      redisMemoryBytes,
    );
  });

  it('leaves the API restart policy as Railway stores the default', () => {
    const api = resources.find((resource) => resource.name === 'api');

    expect(api?.deploy).not.toHaveProperty('restartPolicyType');
    expect(api?.deploy).toMatchObject({ restartPolicyMaxRetries: 5 });
  });

  it.each([
    'AI_TELEMETRY_BACKEND',
    'OTEL_SDK_DISABLED',
    'OTEL_TRACES_EXPORTER',
    'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT',
    'OTEL_EXPORTER_OTLP_TRACES_HEADERS',
    'OTEL_TRACES_SAMPLER_ARG',
  ])('preserves the live ai value of %s', (name) => {
    const ai = resources.find((resource) => resource.name === 'ai');

    expect(ai?.variables?.[name]).toEqual({ type: 'preserve' });
  });

  it('does not override a Last.fm kill switch set in Railway', () => {
    expect(env.LASTFM_ENABLED).toEqual({ type: 'preserve' });
  });

  it('cannot re-enable the Soundiiz transfer', () => {
    expect(literal(env.GUEST_TRANSFER_ENABLED)).toBe('false');
  });

  it('keeps anonymous Spotify access off', () => {
    const declared = literal(env.GUEST_SPOTIFY_ACCESS_ENABLED);

    expect(declared).toBe('false');
    expect(parseGuestSpotifyAccessEnabled(declared as string)).toBe(false);
  });

  it('keeps the allowlist out of the repository', () => {
    expect(env[SPOTIFY_ALLOWED_USER_IDS]).toEqual({ type: 'preserve' });
  });

  it.each([
    'SPOTIFY_TOKEN_ENCRYPTION_KEY',
    'SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY',
  ])('keeps %s out of the repository', (name) => {
    expect(env[name]).toEqual({ type: 'preserve' });
  });

  it('requests only the Spotify scopes the product uses', () => {
    const scopes = String(literal(env.SPOTIFY_SCOPES)).split(' ');

    expect(scopes).not.toContain('user-read-email');
    expect(scopes).not.toContain('user-read-private');
    expect(scopes).toEqual(
      expect.arrayContaining([
        'playlist-read-private',
        'playlist-modify-public',
        'playlist-modify-private',
      ]),
    );
  });
});
