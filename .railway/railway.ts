import {
  defineRailway,
  github,
  postgres,
  preserve,
  project,
  redis,
  service,
} from 'railway/iac'

export default defineRailway(() => {
  const db = postgres('postgres')
  const cache = redis('redis')

  const api = service('api', {
    source: github('camilasabino/blendify', {
      branch: 'main',
      checkSuites: true,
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
      preDeployCommand: ['npm run prisma:deploy -w @blendify/api'],
      startCommand: 'npm run start:prod -w @blendify/api',
      healthcheckPath: '/api/health',
      healthcheckTimeout: 120,
      numReplicas: 1,
      restartPolicyType: 'ON_FAILURE',
      restartPolicyMaxRetries: 5,
    },
    env: {
      RAILPACK_NODE_NPM_INSTALL: 'npm ci',
      NODE_ENV: 'production',
      PORT: '8080',
      FRONTEND_URL: 'https://blendify.camilasabino.dev',
      SPOTIFY_REDIRECT_URI:
        'https://api.blendify.camilasabino.dev/api/auth/spotify/callback',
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
      AI_SERVICE_URL: 'http://ai.railway.internal:8000',
      AI_SERVICE_TOKEN: preserve(),
    },
  })

  const ai = service('ai', {
    source: github('camilasabino/blendify', {
      branch: 'main',
      checkSuites: true,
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
    },
  })

  return project('Blendify', { resources: [db, cache, api, ai] })
})
