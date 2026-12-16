<p align="center">
  <img src="docs/brand/melofuse-isotype-amber.svg" alt="Melofuse logo" width="120" />
</p>

<h1 align="center">Melofuse</h1>

<p align="center">
  Fuse the music you love into new playlists — from artists, genres, a single song, or a plain-language description.
</p>

<p align="center">
  <a href="https://melofuse.app"><strong>Visit Melofuse →</strong></a>
</p>

<p align="center">
  Creating playlists on the hosted app requires an authorized Spotify account.
</p>

<p align="center">
  <a href="https://github.com/camilasabino/blendify/actions/workflows/ci.yml">
    <img alt="CI" src="https://github.com/camilasabino/blendify/actions/workflows/ci.yml/badge.svg" />
  </a>
  <a href="https://app.codecov.io/gh/camilasabino/blendify">
    <img alt="Global coverage" src="https://codecov.io/gh/camilasabino/blendify/branch/main/graph/badge.svg" />
  </a>
</p>

<p align="center">
  <a href="https://app.codecov.io/gh/camilasabino/blendify/flags">
    <img alt="API coverage" src="https://img.shields.io/codecov/c/github/camilasabino/blendify/main?flag=api&label=API" />
  </a>
  <a href="https://app.codecov.io/gh/camilasabino/blendify/flags">
    <img alt="Web coverage" src="https://img.shields.io/codecov/c/github/camilasabino/blendify/main?flag=web&label=Web" />
  </a>
  <a href="https://app.codecov.io/gh/camilasabino/blendify/flags">
    <img alt="AI coverage" src="https://img.shields.io/codecov/c/github/camilasabino/blendify/main?flag=ai&label=AI" />
  </a>
  <a href="https://app.codecov.io/gh/camilasabino/blendify/flags">
    <img alt="Contracts coverage" src="https://img.shields.io/codecov/c/github/camilasabino/blendify/main?flag=contracts&label=Contracts" />
  </a>
</p>

<p align="center">
  <a href="docs/media/landing.webp">
    <img src="docs/media/landing.webp" alt="Melofuse landing page" width="900" />
  </a>
</p>

> Melofuse is an independent project. It is not affiliated with, endorsed by,
> or sponsored by Spotify AB, Last.fm, MusicBrainz or Soundiiz. All product
> names are the property of their respective owners.

## What it does

Melofuse builds a playlist from music you already know and previews it before
anything is saved. It combines the Spotify catalog with Last.fm discovery data,
in three ways to start:

- **Mix** — blend up to 12 artists, or up to 5 MusicBrainz genres.
- **Discover** — branch out from one artist or one song.
- Results can be refined by decade (the release year the catalog reports for each
  song's version) and by excluding live versions. Genre Mix and Discover results can
  also be refined to one region (a musical scene) or to female vocals, both identified
  through Last.fm artist tags; artists you choose yourself are never filtered by them.
- **Create with AI** — describe the playlist in natural language, review what
  Melofuse understood, then create it.

Every generation is a typed, versioned recipe (seeds, result filters,
popularity preference, order, track budget), so a result can be reproduced and reviewed later.

### Access, Guest Mode and Spotify Mode

Which features a deployment offers is decided by the API configuration, and the
web app follows what the API reports. Spotify-backed features are restricted to
an allowlist of Spotify accounts unless anonymous access is explicitly enabled.
Create with AI and Guest transfer have their own switches. See
[`docs/deployment.md`](docs/deployment.md#21-spotify-access-containment).

| | Guest Mode (when anonymous access is enabled) | Spotify Mode (authorized account) |
|---|---|---|
| Account | None | Connect Spotify |
| Mix, Discover, Create with AI | Yes | Yes |
| Result | Temporary preview | Temporary preview, saved to Spotify as a private playlist only when you choose Save to Spotify |
| Destination | Optional transfer to Spotify or another service through [Soundiiz](https://soundiiz.com), when enabled | Explicit save, with the title you edit and an optional Melofuse cover |
| Library and Stats | No | Yes. Library shows saved creations and does not play them |
| Remove songs from a preview | Yes, before transferring | Yes, before Save to Spotify |
| Playback during a generation preview | No | Yes (Spotify Premium): in-page Spotify Embed (“Listen here”) and Spotify Connect (“Play on a device”), including before Save. Published playlists also open in Spotify |

## Create with AI

The model only interprets what you write. A private FastAPI service turns a
prompt (and, after a preview exists, refinement requests) into a typed intent
that you confirm. Melofuse's deterministic application logic then
resolves artists and tracks against Spotify and Last.fm, exactly as Mix and
Discover do. Spotify, Last.fm, and Soundiiz data never reaches the model, and
the model does not choose tracks. Details:
[`docs/engineering/ai-data-handling.md`](docs/engineering/ai-data-handling.md).

<p align="center">
  <a href="docs/media/create-with-ai-review.webp"><img src="docs/media/create-with-ai-review.webp" alt="Create with AI: the interpreted request, ready to confirm" width="49%" /></a>
  <a href="docs/media/create-with-ai-result.webp"><img src="docs/media/create-with-ai-result.webp" alt="Create with AI: a generated preview with refine and save options" width="49%" /></a>
</p>

## Product tour

<p align="center">
  <a href="docs/media/create-home.webp"><img src="docs/media/create-home.webp" alt="Create home with Mix, Discover, and Create with AI" width="49%" /></a>
  <a href="docs/media/playlist-preview.webp"><img src="docs/media/playlist-preview.webp" alt="Playlist preview with Spotify Connect playback" width="49%" /></a>
</p>
<p align="center">
  <a href="docs/media/mix-artists.webp"><img src="docs/media/mix-artists.webp" alt="Mix result from artists" width="49%" /></a>
  <a href="docs/media/discover-track.webp"><img src="docs/media/discover-track.webp" alt="Discover result from a song" width="49%" /></a>
</p>
<p align="center">
  <a href="docs/media/library.webp"><img src="docs/media/library.webp" alt="Library, Spotify-connected" width="49%" /></a>
  <a href="docs/media/stats.webp"><img src="docs/media/stats.webp" alt="Stats, Spotify-connected" width="49%" /></a>
</p>
<p align="center">
  <a href="docs/media/mobile-landing.webp"><img src="docs/media/mobile-landing.webp" alt="Landing page on a phone-sized viewport" width="280" /></a>
</p>

Product Tour screenshots show Spotify Mode on the hosted app (allowlisted
accounts), with real catalog examples from Mix, Discover, and Create with AI.
More captures live in [`docs/media/`](docs/media/README.md).

## Architecture

```mermaid
flowchart TD
    Browser["Browser<br/>React SPA on Cloudflare"] -->|"REST, NDJSON, HTTP-only cookie"| API["NestJS API<br/>only public backend"]
    API --> Spotify["Spotify Web API"]
    API --> LastFm["Last.fm API"]
    API --> Soundiiz["Soundiiz"]
    API --> PG[("PostgreSQL<br/>accounts, Library, Stats")]
    API --> Redis[("Redis<br/>cache, rate limits, AI sessions")]
    API -->|"private network, bearer token"| AI["FastAPI AI service<br/>private, stateless"]
    AI --> Model["Configured model provider<br/>(OpenAI today)"]
```

- The browser talks only to the NestJS API. The AI service has no public
  domain, and its bearer token and the model-provider key never reach the browser.
- The AI service receives only user-authored text and AI-safe structured
  state. It never receives provider data, IDs, URLs, or tokens, and it never
  calls Spotify, Last.fm, or Soundiiz.
- Mix, Discover, publishing, and transfer do not depend on the AI service, so
  they keep working when it is unavailable or disabled.
- The API follows ports-and-adapters: `domain/` has no framework or I/O
  dependencies, `application/` holds use cases, `infrastructure/` holds the
  Spotify, Last.fm, Soundiiz, AI-service, Redis, and Prisma adapters.
- `@melofuse/contracts` (Zod) is the source of truth for request, response,
  and error shapes shared by the API and the web app, and for the wire
  contract of the AI service, which the Python side mirrors.

## Repository structure

npm workspaces monorepo, plus a Python service managed by `uv`:

```text
melofuse/
├── apps/
│   ├── api/          # NestJS API, Prisma schema and migrations
│   ├── web/          # React SPA (Vite), Playwright e2e
│   └── ai/           # private FastAPI AI service (Python, uv; not an npm workspace)
├── packages/
│   └── contracts/    # shared Zod schemas, inferred types, AI-service contract
├── docs/             # deployment runbook, engineering notes, brand and media
└── scripts/          # local lifecycle helpers (start, stop, restart, reset)
```

Each app has its own README: [`apps/api`](apps/api/README.md),
[`apps/web`](apps/web/README.md), [`apps/ai`](apps/ai/README.md), and
[`packages/contracts`](packages/contracts/README.md).

## Tech stack

| | |
|---|---|
| **Web** | React 19, Vite, TypeScript, React Router, TanStack Query, Zustand, Tailwind CSS, React Hook Form, Zod |
| **API** | NestJS 11, Express 5, Prisma, PostgreSQL, Redis (ioredis), Passport, Zod |
| **AI service** | Python 3.13, FastAPI, Pydantic, OpenAI SDK, uv, ruff, pytest |
| **Integrations** | Spotify Web API, Last.fm API, Soundiiz, OpenAI (through the AI service only) |
| **Testing** | Jest, Vitest, Testing Library, Playwright, pytest |
| **Infrastructure** | Cloudflare Workers (web), Railway (API, AI service, PostgreSQL, Redis), GitHub Actions |

## Local development

Requirements: Node 22 (`.nvmrc` is the source for local shells, CI, Cloudflare,
and Railpack; `package.json` `engines.node` is `^22`), npm 10+, Docker
(PostgreSQL 18 + Redis 7 locally, matching CI; production PostgreSQL is also
18), a [Spotify Developer app](https://developer.spotify.com/dashboard), and a
[Last.fm API key](https://www.last.fm/api/account/create). The AI service
additionally needs [uv](https://docs.astral.sh/uv/) and Python 3.13
(`apps/ai/.python-version`).

```bash
npm ci
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

The API reads `apps/api/.env` and falls back to a root `.env` (see the root
`.env.example`, which mirrors the API file).

Set `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `LASTFM_API_KEY`,
`JWT_SECRET` and `SPOTIFY_TOKEN_ENCRYPTION_KEY` (`openssl rand -base64 32`) in
`apps/api/.env`; the API will not start without the key. Discover and
similar-artist calls need Last.fm Pro on the account that owns
`LASTFM_API_KEY` (see `docs/deployment.md`). Use
`http://127.0.0.1:3000/api/auth/spotify/callback` as the redirect URI —
Spotify rejects `localhost`, and origins must match exactly. The scopes are in
`SPOTIFY_SCOPES` in `apps/api/.env.example`.

```bash
npm run infra:start
npm run db:generate && npm run db:migrate
npm run dev:api    # http://127.0.0.1:3000
npm run dev:web    # http://127.0.0.1:5173
```

PostgreSQL and Redis listen on `127.0.0.1` only. They are a **shared** local
Compose project (`name: melofuse`) reused by every Git worktree — see
[Shared local Postgres/Redis](#shared-local-postgresredis). Compose uses volume
`melofuse_pg18_data` (Docker name `melofuse_melofuse_pg18_data`), mounted at
`/var/lib/postgresql` because the official PostgreSQL 18 image stores the
cluster at `/var/lib/postgresql/18/docker`. It does not reuse a PostgreSQL 16
`blendify_pg_data` volume. Existing local installs:
[PostgreSQL 16 → 18](#postgresql-16--18-local-data).

Or `npm run start` for a one-command local start (logs in `.melofuse/logs/`).
That command reuses shared infra, then applies migrations already in the
repository (`prisma migrate deploy`). Creating a new migration stays
`npm run db:migrate` (`prisma migrate dev`).

Spotify-backed features are closed by default. Set `SPOTIFY_ALLOWED_USER_IDS`
in `apps/api/.env` to your Spotify user ID, or
`GUEST_SPOTIFY_ACCESS_ENABLED=true` to use Guest Mode locally.

### AI service (optional)

Mix and Discover run without it. Development builds show Create with AI at
`/app/ai`; without a reachable service it reports AI as unavailable.

```bash
cp apps/ai/.env.example apps/ai/.env   # then use the same AI_SERVICE_TOKEN as apps/api/.env
npm run ai:sync
npm run dev:ai                         # http://127.0.0.1:8000/health
```

Set `AI_SERVICE_URL` and `AI_SERVICE_TOKEN` in `apps/api/.env` so the API can
reach it. `AI_PROVIDER` has no default: use `disabled` to keep interpretation
unavailable, or a real provider (currently `openai`) with `AI_MODEL` and
`AI_PROVIDER_API_KEY` (read only by the AI service). With a real provider,
every interpretation or refinement request is a paid model call. `npm run start` also starts the service when `uv` and
`apps/ai/.env` are present.

Automated tests, lint, and CI use fakes and never call a real model.
Real-model evals are manual and gated behind explicit opt-in (see
[`apps/ai/README.md`](apps/ai/README.md)). Never put production secrets in a
local `.env`.

Production builds show Create with AI only when `VITE_AI_CREATION_ENABLED=true`
is set at build time.

### Shared local Postgres/Redis

Postgres and Redis are development infrastructure shared across all Melofuse
Git worktrees. Application processes (API, Web, AI) stay per-worktree under
`.melofuse/`; containers and volumes do not.

| Piece | Identity |
|---|---|
| Compose project | `melofuse` (top-level `name:` in `docker-compose.yml`, also forced with `-p`) |
| Postgres volume | `melofuse_melofuse_pg18_data` |
| Redis volume | `melofuse_melofuse_redis_data` |
| Host ports | `127.0.0.1:5432`, `127.0.0.1:6379` |

| Command | Behaviour |
|---|---|
| `npm run start` / `restart` | Start or reuse shared infra, then this worktree's app |
| `npm run stop` | Stop this worktree's app only; leave Postgres/Redis running |
| `npm run stop:all` | Stop app and shared infra (volumes kept) |
| `npm run infra:start` | Start or reuse Postgres/Redis only |
| `npm run infra:stop` | Stop shared infra without deleting volumes |
| `npm run infra:status` | Containers, pinned volumes, and any leftover worktree volumes |
| `npm run docker:up` / `docker:down` | Aliases of `infra:start` / `infra:stop` |

**Worktree workflow:** run lifecycle commands from any worktree that includes
this Compose file. They all target the same project. Do not run two app
stacks on the default ports at once — use `npm run stop` in the other
worktree first (or change ports only if you also retarget Nest/Vite/CORS).

**Updating an older worktree** (still on a branch without shared Compose):

1. Merge or rebase `main` (or cherry-pick the shared-infra commit) so that
   worktree has `name: melofuse` in `docker-compose.yml` and `scripts/infra.sh`.
2. Stop that worktree's app: `npm run stop`.
3. If old fixed names still exist, remove **containers only** (volumes stay):

   ```bash
   docker ps -a --filter name=blendify-postgres --filter name=blendify-redis
   docker rm -f blendify-postgres blendify-redis
   ```

4. From the updated worktree: `npm run infra:start` (or `npm run start`).
   Confirm `npm run infra:status` shows Compose project `melofuse` and volumes
   `melofuse_melofuse_pg18_data` / `melofuse_melofuse_redis_data`.

Do not run `docker compose` from a worktree that still has `container_name:`
and no top-level `name: melofuse` — that recreates the old per-directory
project and can conflict on ports 5432/6379.

**Legacy recovery** (name conflicts from older `container_name:` setups):

```bash
docker rm -f blendify-postgres blendify-redis   # does not delete volumes
npm run infra:status
npm run infra:start
```

If `npm run infra:status` lists leftover volumes named like
`melofuse-<worktree>_melofuse_pg18_data`, they are unused by the shared
project. Remove them only when you no longer need that dataset:

```bash
docker volume rm melofuse-m9_melofuse_pg18_data   # example; confirm the name first
```

**Limits of sharing:** branches with different Prisma migrations share one
database — migrate from the worktree you intend to run, and expect other
branches to need migrate/reset when schemas diverge. Redis cache entries can
be incompatible across versions; if behaviour looks stale after switching
branches, flush or recreate only the Redis volume after confirming the name,
or rely on TTL expiry. `npm run reset` asks for confirmation before deleting
the **shared** Postgres and Redis volumes for every worktree — treat it as
machine-wide for local Melofuse, not per-branch. Non-interactive shells abort
unless you pass `npm run reset -- --yes` deliberately. CI keeps using disposable
GitHub Actions service containers and never touches these Docker volumes.

### Switching from the Blendify local stack

Before the rename the shared Compose project was `blendify`, with volumes
`blendify_blendify_pg18_data` and `blendify_blendify_redis_data`. Melofuse
starts from an empty database: nothing is migrated or reused, and both
projects bind `127.0.0.1:5432` and `127.0.0.1:6379`, so only one can run.

1. Stop the app in every worktree that still runs the Blendify stack:
   `npm run stop`.
2. Stop the old containers without deleting their volumes:
   `docker compose -p blendify stop`.
3. In `apps/api/.env`, set the local database to the new credentials:
   `DATABASE_URL=postgresql://melofuse:melofuse@127.0.0.1:5432/melofuse?schema=public`
   (see `apps/api/.env.example`).
4. `npm run infra:start`, then `npm run db:migrate` (or `npm run start`).
5. Delete the old `blendify` containers and volumes only when you no longer
   need them: `docker compose -p blendify down` keeps volumes;
   `docker volume rm blendify_blendify_pg18_data blendify_blendify_redis_data`
   removes the data for good.

The local runtime directory also moved from `.blendify/` to `.melofuse/`;
an old `.blendify/` directory is ignored and can be deleted.

### PostgreSQL 16 → 18 local data

Compose no longer mounts or starts the PostgreSQL 16 volume
`blendify_pg_data` (on disk that is usually `blendify_blendify_pg_data`,
Compose project plus volume name). The 18 image will not start on that
volume: its `PGDATA` is `/var/lib/postgresql/18/docker`, and mounting leftover
16 files at the old `/var/lib/postgresql/data` path makes the entrypoint
refuse to boot. Do not point a 18 container at the old volume, rename it onto
`melofuse_pg18_data`, or run `docker compose down -v` as the upgrade step
(`-v` would delete Redis data as well as Postgres).

**Disposable local database** (usual for this repo; local data is synthetic):

```bash
npm run infra:stop
npm run infra:start
npm run db:generate && npm run db:migrate
```

`npm run reset` also recreates the *shared* Compose volumes after an
interactive confirmation (`npm run reset -- --yes` for deliberate
non-interactive use). Neither command removes an unreferenced PostgreSQL 16
volume.
Drop it only after you no longer need the 16 cluster:

```bash
docker volume ls
docker volume rm blendify_blendify_pg_data   # typical name; confirm in the list
```

**Keep a local 16 database** (still synthetic/dev data only — never a
production dump):

1. While the 16 container is still running, dump it with that server's
   `pg_dump`:

   ```bash
   docker compose -p melofuse exec -T postgres pg_dump -U melofuse -Fc --no-owner melofuse > melofuse-local.dump
   ```

2. Stop Compose without deleting volumes: `npm run infra:stop`.
3. Start this revision: `npm run infra:start`. Wait until `postgres` is
   healthy (empty 18 cluster on `melofuse_pg18_data`).
4. Restore with the 18 client inside the new container:

   ```bash
   docker compose -p melofuse exec -T postgres pg_restore -U melofuse -d melofuse --no-owner --clean --if-exists < melofuse-local.dump
   ```

If restore reports object errors, fall back to the disposable path and
re-run Prisma migrations. Prisma migrations are portable across 16 and 18;
this upgrade does not rewrite them.

## Commands

```bash
npm run build        # build contracts, API, and web
npm test             # contract, API, and web tests
npm run test:e2e     # Playwright browser suite (mocked API)
npm run test:scripts # CI gate and runtime-pin checks
npm run lint         # ESLint + oxlint
npm run format:check # Prettier (API)
npm run test:ai      # AI service tests (pytest)
npm run lint:ai      # AI service lint + format check (ruff)
npm run test:cov     # coverage for contracts, API, web, and AI
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org/)
(`feat:`, `fix:`, `docs:`, …), enforced by Husky + commitlint on `commit-msg`
and again on `pre-push` for the commits being pushed. `pre-commit` runs lint.
Staged files under `apps/ai` also run ruff.

## Testing and quality

Jest (API), Vitest (web and contracts), pytest (AI service), and a Playwright
suite that mocks Melofuse's own API at the browser boundary, so no test calls
Spotify, Last.fm, Soundiiz, or OpenAI. CI runs Railway IaC validation,
script checks for the aggregate gate and runtime pins, formatting, lint, each
test suite (including the AI service), a full build, and the e2e suite on
every pull request and on `main`, then an aggregate `CI` gate that rejects
failed, cancelled, missing, or unexpectedly skipped jobs. Commit messages are
linted on pull requests. SonarCloud is not part of the pipeline.

`npm run test:cov` (or `test:cov:contracts`, `test:cov:api`, `test:cov:web`,
and `test:cov:ai`) runs those same mocked suites with coverage and writes a
gitignored HTML report plus LCOV and JSON under each workspace's `coverage/`
directory. CI collects that report inside the existing test jobs after the
coverage command, posts the totals on the job summary, and keeps the artifact
for 7 days. Setup failures skip those steps; a failing suite still publishes
a report that was written; a passing suite with no summary fails the job.
When the coverage command succeeds, CI also uploads that report to
[Codecov](https://app.codecov.io/gh/camilasabino/blendify). The upload does
not gate merges. Metrics stay
per workspace; nothing is averaged, and no percentage is required yet. How to
read the numbers, and which files are excluded, is in
[`docs/engineering/code-conventions.md`](docs/engineering/code-conventions.md#test-coverage).

Dependabot opens monthly version-update PRs for npm (workspace root), uv
(`apps/ai`), and GitHub Actions on the first day of each month at 06:00
America/Argentina/Buenos_Aires. Where the ecosystem supports SemVer cooldowns,
a release waits 30 days for a major, 14 days for a minor, and 7 days for a
patch. GitHub Actions only supports a general cooldown, so every version bump
waits 7 days. Security updates stay independent of this schedule. Packages
with real version coupling get their own group covering major, minor and patch
(npm: React, Vitest, Vite, Tailwind, NestJS core, Jest; uv: OpenTelemetry,
whose 1.x core and 0.x beta packages release together). Prisma's CLI and
client stay in their own group for minor and patch only. Specific groups
are listed first because a dependency joins the first group it matches;
remaining minor and patch updates fall into the generic
production/development groups and majors stay
independent. The patterns live in `.github/dependabot.yml`. GitHub Actions are pinned to full-length commit SHAs with a
version comment (`owner/action@<sha> # vX.Y.Z`) so Dependabot can still bump
the pin. There is no automerge, and Compose images (`postgres:18-alpine`,
`redis:7-alpine`) are not a Dependabot ecosystem: a major bump is a runtime
migration, and the floating `*-alpine` tags would not give useful patch PRs.
Review those images with the runtime policy, not as routine dependency PRs.
Major `@types/node` updates stay ignored until a Node runtime migration.
The root, API, and web depend on `@types/node@^22.12.0`, on the same major as
`.nvmrc` and `engines.node`. The `22.12.0` floor matches the Vite peer range.
Major `prisma` and `@prisma/client` updates stay ignored until a deliberate
Prisma 7 migration: the schema still declares Prisma 6's
`url = env("DATABASE_URL")` datasource, which Prisma 7 rejects.

## Deployment

Cloudflare Workers serves the web SPA. The API and the private AI service run
on Railway with PostgreSQL and Redis on its private network. GitHub Actions
runs CI and deploys the web app once CI passes on `main`; Railway deploys the
API and AI service from their own GitHub triggers. Topology, environment
variables, IaC, backups, and rollback are documented in
[`docs/deployment.md`](docs/deployment.md).

## Security and privacy

- Report vulnerabilities privately per [`SECURITY.md`](SECURITY.md).
- Spotify tokens live only in PostgreSQL, encrypted with AES-256-GCM; the
  browser holds only an HTTP-only, `Secure` session cookie. Melofuse stores no
  email address. Disconnecting deletes the account and never touches Spotify
  playlists ([OAuth lifecycle](docs/deployment.md#23-spotify-oauth-lifecycle-and-security)).
- Spotify-backed API routes are deny-by-default and enforced on the server,
  before any provider call or cache read.
- Create with AI sessions live in Redis for 30 minutes. A Guest session is
  opened only with a random access key sent in a request header, never in a
  URL.
- Logs record metadata (operation, result, duration, counts), not prompts,
  track names, or provider content. Outbound logs redact credentials.
- One normalized error envelope for every API response.
- Account deletion is self-service and removes the account, Library, and Stats
  from PostgreSQL immediately.
- See the [terms of use](https://melofuse.app/terms), the
  [privacy policy](https://melofuse.app/privacy) and
  [`docs/engineering/ai-data-handling.md`](docs/engineering/ai-data-handling.md).

## Documentation

| Document | Audience |
|---|---|
| [`apps/api/README.md`](apps/api/README.md), [`apps/web/README.md`](apps/web/README.md), [`apps/ai/README.md`](apps/ai/README.md), [`packages/contracts/README.md`](packages/contracts/README.md) | Working inside one workspace |
| [`docs/engineering/code-conventions.md`](docs/engineering/code-conventions.md) | Architecture and review conventions |
| [`docs/engineering/ai-data-handling.md`](docs/engineering/ai-data-handling.md) | Where AI data goes and what is logged |
| [`docs/deployment.md`](docs/deployment.md) | Production runbook |
| [`SECURITY.md`](SECURITY.md) | Vulnerability reporting |
| [`docs/media/README.md`](docs/media/README.md) | Screenshot and media maintenance |

## External services

Spotify Web API (catalog, playback, publishing), Last.fm API (discovery data),
[Soundiiz](https://soundiiz.com) (Guest playlist transfer, when enabled), and OpenAI
(request interpretation, behind the private AI service). Melofuse credits
Spotify and Last.fm wherever their data is shown, per each provider's terms.

## Language deep links

Melofuse opens in an explicit language with `?lang=es`, `?lang=en`, or
`?lang=pt` (for example `https://melofuse.app/?lang=en`).
Precedence: valid `?lang=` > stored preference > browser language > English.
A valid `?lang=` is saved as the new preference; invalid values are ignored.

## Status

Live in production and actively maintained. Internal APIs and data contracts
may continue to evolve.

## License

All rights reserved. No open-source license is granted for reuse or
redistribution.
