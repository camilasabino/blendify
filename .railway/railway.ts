import {
  defineRailway,
  github,
  postgres,
  preserve,
  project,
  redis,
  service,
} from 'railway/iac'

const redisContainerMemoryBytes = 512 * 1024 * 1024

export default defineRailway(() => {
  const db = postgres('postgres')
  const cache = redis('redis')
  // redis() accepts only a region. DatabaseNode still has DeployConfig, which
  // is the field Railway already stores for this cap.
  cache.deploy = {
    limitOverride: {
      containers: { memoryBytes: redisContainerMemoryBytes },
    },
  }

  const api = service('api', {
    source: github('camilasabino/melofuse', {
      branch: 'main',
    }),
    build: {
      builder: 'RAILPACK',
      buildCommand: 'npm run build:api',
      watchPatterns: [
        'apps/api/**',
        'packages/contracts/**',
        'package.json',
        'package-lock.json',
        '.nvmrc',
        '!apps/api/README.md',
        '!packages/contracts/README.md',
      ],
    },
    deploy: {
      preDeployCommand: ['npm run prisma:deploy -w @melofuse/api'],
      startCommand: 'npm run start:prod -w @melofuse/api',
      healthcheckPath: '/api/health',
      healthcheckTimeout: 120,
      numReplicas: 1,
      restartPolicyMaxRetries: 5,
    },
    env: {
      RAILPACK_NODE_NPM_INSTALL: 'npm ci',
      NODE_ENV: 'production',
      PORT: '8080',
      FRONTEND_URL: 'https://melofuse.app',
      SPOTIFY_REDIRECT_URI:
        'https://api.melofuse.app/api/auth/spotify/callback',
      SPOTIFY_SCOPES:
        'playlist-read-private playlist-modify-public playlist-modify-private ugc-image-upload user-read-playback-state user-modify-playback-state',
      SPOTIFY_CATALOG_MARKET: 'AR',
      TRUST_PROXY: '1',
      CLIENT_IP_SOURCE: 'railway-x-forwarded-for',
      GUEST_TRANSFER_ENABLED: 'false',
      GUEST_SPOTIFY_ACCESS_ENABLED: 'false',
      SPOTIFY_ALLOWED_USER_IDS: preserve(),
      DATABASE_URL: db.env.DATABASE_URL,
      REDIS_URL: cache.env.REDIS_URL,
      SPOTIFY_CLIENT_ID: preserve(),
      SPOTIFY_CLIENT_SECRET: preserve(),
      JWT_SECRET: preserve(),
      SPOTIFY_TOKEN_ENCRYPTION_KEY: preserve(),
      SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY: preserve(),
      LASTFM_API_KEY: preserve(),
      LASTFM_ENABLED: preserve(),
      AI_SERVICE_URL: 'http://ai.railway.internal:8000',
      AI_SERVICE_TOKEN: preserve(),
    },
  })

  const ai = service('ai', {
    source: github('camilasabino/melofuse', {
      branch: 'main',
      rootDirectory: 'apps/ai',
    }),
    build: {
      builder: 'RAILPACK',
      watchPatterns: ['apps/ai/**', '!apps/ai/README.md'],
    },
    deploy: {
      startCommand: 'python -m app.server',
      healthcheckPath: '/health',
      drainingSeconds: 30,
    },
    regions: { sfo: 1 },
    env: {
      AI_SERVICE_ENV: 'production',
      PORT: '8000',
      AI_PROVIDER: 'openai',
      AI_MODEL: 'gpt-5.6-luna',
      AI_PROVIDER_API_KEY: preserve(),
      AI_SERVICE_TOKEN: preserve(),
      AI_TELEMETRY_BACKEND: preserve(),
      OTEL_SDK_DISABLED: preserve(),
      OTEL_TRACES_EXPORTER: preserve(),
      OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: preserve(),
      OTEL_EXPORTER_OTLP_TRACES_HEADERS: preserve(),
      OTEL_TRACES_SAMPLER_ARG: preserve(),
    },
  })

  return project('melofuse', { resources: [db, cache, api, ai] })
})
