# Melofuse API

NestJS 11 backend for Melofuse and the only public backend in the system. It
serves the web app, owns authentication and sessions, talks to Spotify,
Last.fm, and Soundiiz, and is the sole caller of the private AI service.

Product overview and setup: [root README](../../README.md). Production
operations: [`docs/deployment.md`](../../docs/deployment.md).

## Responsibilities

- Spotify OAuth and session management; catalog reads use a Client Credentials
  app token.
- Access to Spotify-backed routes (see below).
- Playlist generation for Mix and Discover (streamed as NDJSON progress).
  Spotify Mode generates a temporary preview (`/api/previews`) and writes to
  Spotify only on an explicit save (`POST /api/previews/:previewId/save`).
- Library, Stats, and playback control.
- Create with AI sessions: interpretation, clarification, generation,
  refinement, publishing, and transfer (`/api/ai/sessions`).
- Guest playlist transfer through Soundiiz, behind `GUEST_TRANSFER_ENABLED`.
- Rate limits, generation concurrency, and the provider-content firewall
  toward the AI service.

## Spotify access

`SpotifyAccessGuard` is a global guard: every route requires an allowed caller
unless its controller or handler is marked `@SpotifyIndependent()`. A caller is
allowed when `GUEST_SPOTIFY_ACCESS_ENABLED=true`, or when the signed-in account's
Spotify user ID is listed in `SPOTIFY_ALLOWED_USER_IDS`. Otherwise the request is
rejected with `SPOTIFY_ACCESS_RESTRICTED` (401 signed out, 403 signed in) before
validation, rate limiting, cache reads, or provider calls. Signing in, logging
out and account deletion are independent of the list, and `GET /api/auth/me`
reports the caller's `spotifyAccess`.

A new route is gated unless marked. `src/spotify-access-containment.spec.ts`
fails until the route is classified; mark it independent only if it can neither
call Spotify or Last.fm nor return their content. `GET /api/artists/similar`
calls only Last.fm and is gated because Last.fm requires written approval for
public access.

## Terms of Use acceptance

`TermsAcceptanceGuard` is a global guard registered after `SpotifyAccessGuard`:
every route requires acceptance of the current `TERMS_VERSION` (from
`@melofuse/contracts`) unless marked `@TermsExempt()` (auth, account, health,
Stats reset and `POST /api/terms/accept`). Signed-in users are checked against
`users.termsVersion`; anonymous callers against the signed `melofuse_terms`
cookie. Missing acceptance returns `TERMS_ACCEPTANCE_REQUIRED` (403); a stale
version in `POST /api/terms/accept` returns `TERMS_VERSION_MISMATCH` (409). The
OAuth callback refuses to create a new account without acceptance
(`?auth_error=terms_required`). Bumping `TERMS_VERSION` renews acceptance for
everyone. See `docs/deployment.md` section 24.

Stored Spotify credentials must be in the encrypted `v1` format; any other
value is treated as unreadable and the user is asked to reconnect (the account
is never deleted for it).

## Architecture

Ports-and-adapters under `src/`:

| Layer | Contents |
|---|---|
| `domain/` | Entities, value objects, rules, strategies (allocation, ordering), specifications, AI intent rules, repository ports. No framework or I/O. |
| `application/` | Use cases and services that orchestrate the domain through ports. |
| `infrastructure/` | Adapters: Spotify (catalog, playlist, playback, auth, quota), Last.fm, Soundiiz, AI service, Redis cache and request-limit stores, Prisma repositories, auth. |
| `modules/` | NestJS wiring per feature (auth, catalog, generation, playlists, playback, stats, transfers, account, ai, health). |
| `presentation/` | Controllers, guards, pipes, and the exception filter (one normalized error envelope). |

Conventions and boundaries are in
[`docs/engineering/code-conventions.md`](../../docs/engineering/code-conventions.md).
Imports across directories use the `@/*` alias.

## Boundaries

| Dependency | Role |
|---|---|
| Spotify Web API | Catalog search and metadata, playlist publishing, playback. Catalog calls use an app token. Publishing, an explicit availability check, removing a publication and playback use the signed-in user's token. Home, Library and View recipe do not call Spotify. |
| Last.fm API | Discovery only: similar artists, similar tracks, and tag charts. The account that owns `LASTFM_API_KEY` needs an active Last.fm Pro subscription. Spotify stays the catalog and publishing provider. |
| Soundiiz | Guest transfer. Only the title, description, and per-track title, artists, and ISRC are sent. |
| AI service | Reached through the `INTENT_INTERPRETER` port (`infrastructure/ai`) over the private network with a bearer token. Requests carry only user-authored text and AI-safe intent state. Optional: without `AI_SERVICE_URL` and `AI_SERVICE_TOKEN` every `/api/ai/sessions` route, including existing sessions, answers `AI_UNAVAILABLE` while everything else keeps working. |
| PostgreSQL (Prisma) | Users and their Spotify tokens, Library playlists and recipes, seed usage, and usage stats. Guests store nothing. |
| Redis | Search and catalog cache, rate-limit and concurrency counters, and Create with AI sessions (30-minute TTL). Falls back to process memory for the cache when unreachable; some limits fail closed (see the runbook). |

## Authentication

Spotify OAuth authorization-code flow. Spotify tokens are stored server-side
in PostgreSQL, encrypted with AES-256-GCM (`SPOTIFY_TOKEN_ENCRYPTION_KEY`). A
rejected (revoked, expired or replaced) authorization is detected on refresh and
by a daily check; the tokens are removed and the user reconnects, and nothing is
deleted automatically. See
[`docs/deployment.md`](../../docs/deployment.md#23-spotify-oauth-lifecycle-and-security). The browser only holds the `melofuse_session` cookie:
`HttpOnly`, `Secure`, `SameSite=Lax`, host-only, a 7-day signed JWT. Requests
that change state are checked by `OriginCsrfGuard` against `FRONTEND_URL`.

Create with AI sessions use a separate ownership credential for Guests: a
random access key sent in the `X-Ai-Session-Key` header, from which the public
session id in the URL is derived one way. See
[`docs/engineering/ai-data-handling.md`](../../docs/engineering/ai-data-handling.md).

## Shared contracts

Request, response, and error shapes come from
[`@melofuse/contracts`](../../packages/contracts/README.md); the API infers
types from the same Zod schemas as the web app. Domain entities may
intentionally differ from wire DTOs.

## Local setup

Requirements: Node 22, Docker for PostgreSQL 18 and Redis 7, a Spotify
Developer app, and a Last.fm API key (see the root README for the redirect URI
and scopes). Local Compose is a shared project (`melofuse`) across Git
worktrees; it binds both databases to `127.0.0.1` and uses the PostgreSQL 18
volume layout (`melofuse_melofuse_pg18_data` at `/var/lib/postgresql`).

```bash
npm ci                                       # from the repository root
cp apps/api/.env.example apps/api/.env
npm run infra:start
npm run db:generate && npm run db:migrate
npm run dev:api                              # http://127.0.0.1:3000
```

`apps/api/.env.example` is the source for variable names and local values. The
API loads `apps/api/.env` first and falls back to a root `.env` (the root
`.env.example` mirrors it). The groups are: application (`PORT`, `FRONTEND_URL`), data stores (`DATABASE_URL`,
`REDIS_URL`), request protection (`TRUST_PROXY`, `CLIENT_IP_SOURCE`, rate-limit
and concurrency settings), Spotify access (`GUEST_SPOTIFY_ACCESS_ENABLED`,
`SPOTIFY_ALLOWED_USER_IDS`), the Guest transfer gate, the optional AI service
(`AI_SERVICE_URL`, `AI_SERVICE_TOKEN`), `JWT_SECRET`, Spotify OAuth
(including `SPOTIFY_TOKEN_ENCRYPTION_KEY`), and `LASTFM_API_KEY`. Production requirements are enforced at startup by
`src/config/production-environment.ts`.

Swagger is served at `/api/docs` outside production only.

## Migrations

```bash
npm run db:migrate                   # prisma migrate dev (local only)
npm run prisma:deploy -w @melofuse/api   # prisma migrate deploy (what production runs)
```

Never run `migrate dev`, `db push`, or `migrate reset` against production.
Migrations must be expand-only; see the runbook.

## Commands

```bash
npm run dev:api                            # watch mode (from the root)
npm run test:api                           # Jest
npm run test:cov:api                       # Jest coverage (gitignored apps/api/coverage/)
npm test -w @melofuse/api -- path/to/file.spec.ts
npm run lint -w @melofuse/api              # ESLint
npm run format:check -w @melofuse/api      # Prettier
npm run build:api                          # contracts, Prisma client, Nest build
```

Tests use fakes and mocks for Spotify, Last.fm, Soundiiz, and the AI service.
Redis integration specs run only when `REDIS_TEST_URL` is set, and the PostgreSQL
ones only when `POSTGRES_TEST_URL` points to a disposable database; otherwise they
are skipped. CI sets both, together with `REQUIRE_REDIS_TESTS=true` and
`REQUIRE_POSTGRES_TESTS=true`, which make a missing URL fail. No command here calls a
real provider or model, and none should: paid AI calls need explicit approval per run.
