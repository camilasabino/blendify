# Melofuse — Production deployment runbook

This document is enough to recreate production from scratch. It covers the
topology, every dashboard setting, environment variables, the deploy and
migration workflow, smoke tests, and rollback.

Spotify-backed features are restricted to authorized accounts, and Guest
transfer is switched off while the app is on Spotify's Personal Tier (see
[Spotify access containment](#21-spotify-access-containment)). Create with AI
stays configured, behind the same access policy.

## 1. Topology

```
browser ──► Cloudflare (Workers static assets) ─────────► https://melofuse.app
browser ──► Railway edge (TLS, Let's Encrypt) ─► NestJS ─► https://api.melofuse.app
                                                  │
                                                  └─ Railway private network ─► PostgreSQL, Redis
                                                                            └─► ai (FastAPI) ─► model provider (OpenAI)
```

| Piece | Where | Notes |
|---|---|---|
| Web SPA | Cloudflare Workers static assets (`apps/web/wrangler.jsonc`) | Custom domain `melofuse.app`, one HTML document per client route |
| API | Railway service `api` (Infrastructure as Code: `.railway/railway.ts`), Hobby plan, 1 replica | Custom domain `api.melofuse.app`, **DNS-only** |
| PostgreSQL | Railway `postgres` database (`.railway/railway.ts`) | Private network only; backups by manual `pg_dump` (section 7) |
| Redis | Railway `redis` database (`.railway/railway.ts`) | Private network only, `noeviction`, no persistence |
| AI service | Railway service `ai` (`.railway/railway.ts`), 1 replica | Private network only (`ai.railway.internal:8000`), no public domain; reached only by `api` (section 19) |

Decisions:

- The API is **not** proxied through Cloudflare. Cloudflare Universal SSL covers
  a second proxy would change the client-IP chain (see [client IP](#5-client-ip-client_ip_source-and-trust_proxy));
  `api.melofuse.app` stays **DNS only** and Railway terminates TLS.
- The browser calls the API origin directly with `credentials: 'include'`.
- The AI service joins the same Railway project and is reached by `api` over
  `ai.railway.internal`; the browser never calls it (section 19).

## 2. DNS (Cloudflare zone `melofuse.app`)

| Name | Type | Target | Proxy |
|---|---|---|---|
| `@` (apex) | Created automatically by the Worker custom domain | Worker `melofuse-web` | Proxied |
| `api` | `CNAME` | Target shown by Railway for the custom domain | **DNS only** |
| Railway verification record, if Railway shows one | `TXT` | Value shown by Railway | DNS only |

The personal `camilasabino.dev` site is a different zone and is not changed.

## 3. Frontend (Cloudflare Workers static assets)

Repository config: `apps/web/wrangler.jsonc`

- `assets.directory: ./dist`, `not_found_handling: 404-page`. The build emits
  one HTML document per client route (`privacy.html`, `terms.html`,
  `create/discover.html`, and so on) plus `404.html`, all from `index.html`
  (`apps/web/config/route-documents.ts`). Known routes return 200; public pages
  carry their own title, description and canonical before any script runs. Any
  other path returns 404 with the app shell, which sends the visitor to `/`.
  A new client route needs a constant in `apps/web/src/lib/app-routes.ts` (or an
  entry in `INDEXABLE_PATHS`), otherwise a direct load of it answers 404.
- Files under `apps/web/public/` are copied to the root of `dist/` and served as
  themselves, including `robots.txt` and `sitemap.xml`.
- `apps/web/public/_redirects` sends the six URLs the app used under `/app` to
  their current routes, with a `302` that keeps the query string. There is no
  wildcard: any other path under `/app` returns 404. The same mapping drives the
  client router (`apps/web/src/lib/legacy-app-routes.ts`), and a test keeps both
  in sync.
- The API sends a completed Spotify login to `/create` (`POST_LOGIN_PATH`,
  checked against the web routes by `scripts/oauth-post-login-path.test.mjs`).
  A web from before the route change (#67) answers that path with a 404, so
  once this API is deployed, rolling the web back that far also requires
  reverting `POST_LOGIN_PATH` to `/app`: deploy the API with `/app` first, then
  roll back the web. An API rolled back to `/app` needs no web change, because
  the redirect above takes that path to `/create`.
- No `routes`: the custom domain `melofuse.app` is attached to the Worker in the
  Cloudflare dashboard, and `wrangler deploy` leaves it untouched.
- `workers_dev: false`, `preview_urls: false`: the custom domain is the only
  public origin, which must match `FRONTEND_URL` exactly.

Security headers: `apps/web/public/_headers` (copied to `dist/_headers`):

| Header | Value |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `X-Frame-Options` | `DENY` |
| `Content-Security-Policy` | `frame-ancestors 'none'` (framing only; no resource allowlist) |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |
| `Cache-Control` on `/assets/*` | `public, max-age=31536000, immutable` (hashed Vite assets) |
| `X-Robots-Tag` on `/create`, `/create/*`, `/library`, `/stats` and `/spotify-access` | `noindex, follow` (their documents also carry `noindex` in the HTML) |

A full resource CSP is intentionally not set: it would need an inventory of
Spotify image hosts, Google Fonts, and the API origin, tested end to end.

### 3.1 How the live frontend is deployed (GitHub Actions + Wrangler CLI)

Workers Builds is **not** connected for `melofuse-web`. The production Worker
is uploaded by CI:

- `.github/workflows/ci.yml` ("CI") runs on every pull request and on every
  push to `main`. Jobs: `commitlint` (pull requests only), `quality`
  (Railway IaC check, script tests, format, lint, full build), `test-contracts`,
  `test-api`, `test-web`, `test-ai`, `e2e`, and `visual`, each on its own
  runner.
  An aggregate `CI` job (`scripts/ci-gate.mjs`) always runs afterward and
  fails the workflow if any required job failed, was cancelled, is missing,
  or was skipped when it should have run. Node comes from `.nvmrc`. Python
  3.13 comes from `apps/ai/.python-version` via `uv sync --locked`. The
  workflow never deploys.
- `.github/workflows/deploy-web.yml` ("Deploy Web") triggers via
  `workflow_run` once "CI" finishes on `main`, and only runs its `deploy` job
  when that CI run's conclusion is `success`. Because the aggregate gate is
  part of the same workflow, a failed, cancelled, or unexpectedly skipped
  suite keeps the workflow conclusion from becoming `success` and therefore
  blocks Cloudflare deploys. Deploy Railway (section 4.10) uses that same
  workflow conclusion, including the aggregate gate. Deploy Web
  checks out the exact commit CI tested (`workflow_run.head_sha`), runs
  `npm run build:web` with `VITE_API_URL=https://api.melofuse.app` and
  `VITE_AI_CREATION_ENABLED=true`, then
  `npm exec --no -- wrangler deploy --config apps/web/wrangler.jsonc` using the
  `MELOFUSE_CLOUDFLARE_API_TOKEN` secret and the `CLOUDFLARE_ACCOUNT_ID` variable
  (section 8.1), followed by a non-destructive HTTP smoke check against
  `https://melofuse.app`. A `deploy-frontend-production`
  concurrency group (not cancel-in-progress) keeps at most one deploy
  in-flight and prevents an older commit from deploying after a newer one.
  Both workflows pin every external Action to the full-length commit SHA of
  the version currently in use, with a readable tag in a comment
  (`owner/action@<40-char-sha> # vX.Y.Z`). Dependabot's `github-actions`
  ecosystem updates those pins when it can match the comment. Checkout sets
  `persist-credentials: false`. There is no `pull_request_target` job.
  Playwright artifacts upload only on failure and expire after seven days.

**Railway deploys from the CI workflow conclusion.** `api` and `ai` reach
production only through "Deploy Railway" (section 4.10), and only when the
repository variable `MELOFUSE_RAILWAY_DEPLOY_ENABLED` is `true`. The candidate is a
full SHA on `main` whose "CI" push concluded `success`. The aggregate `CI`
job sits inside that workflow, so a failed, cancelled, or unexpectedly
skipped required suite keeps the conclusion off `success`. CodeQL, Dependabot
version updates, Dependabot security updates, Deploy Web, and suites from
other GitHub Apps are not the Railway gate. Autodeploy is off. Disabling it
removes the GitHub deployment triggers, so `checkSuites` is unset and Railway
does not wait on every Actions suite.

With any other value of `MELOFUSE_RAILWAY_DEPLOY_ENABLED`, including an unset
variable, the workflow skips and does not call Railway. Section 4.10 records
the cutover and the rollback.

"Deploy Web" has its own gate: it runs only when the repository variable
`MELOFUSE_WEB_DEPLOY_ENABLED` is `true`. Both gates, the deploy tokens and the
Railway IDs use `MELOFUSE_`-prefixed names (section 8.1.1).

**"CI" concurrency on `main` is per-commit, not shared.** PR runs use
`group: ci-CI-<PR number>` with `cancel-in-progress: true` (a new push to the
same PR cancels its own superseded run). Pushes to `main` use
`group: ci-CI-main-<commit sha>` with `cancel-in-progress: false` — every
commit on `main` gets its own group, so pushing a second commit never cancels
the first commit's still-running "CI". Railway's own docs warn that a
mandatory check workflow sitting in a concurrency group that cancels queued
runs can get cancelled and (if another workflow on that same commit still
succeeded) let a deployment through without it; keeping each `main` commit in
its own group removes that risk entirely for "CI" and, by extension, for
"Deploy Web".

**Branch protection.** `main` is covered by a repository ruleset ("main
required checks"). After this pipeline lands, the intended required check is
the aggregate job named `CI` (it already encodes `quality`,
`test-contracts`, `test-api`, `test-web`, `test-ai`, `e2e`, `visual`, and
PR-only `commitlint`). Until the ruleset is updated by the owner, the previous
per-job checks may still be configured. `Deploy Web` (downstream of CI) is
intentionally not a required merge check, and Railway's own deploy is not a
GitHub merge check. Direct pushes to `main` remain allowed; no PR-review
count is required. Force-push and branch-deletion protections, owner bypass
policy, Dependabot alerts, secret scanning, and Private Vulnerability
Reporting are owner-managed repository settings — see
[`SECURITY.md`](../SECURITY.md) for disclosure, not for those toggles.

Manual deploy from a local clean checkout is still available as a fallback:

```sh
nvm use                      # Node 22 from .nvmrc
npm ci
VITE_API_URL=https://api.melofuse.app VITE_AI_CREATION_ENABLED=true npm run build:web
npm exec --no -- wrangler deploy --config apps/web/wrangler.jsonc
```

The uploaded version records `source: wrangler` and
`workers/triggered_by: upload` in its Cloudflare metadata, with the commit
short SHA as the deploy message.

### 3.2 Workers Builds (not active; reference for a future switch)

| Setting | Value |
|---|---|
| Repository / branch | `camilasabino/melofuse` / `main` |
| Root directory | `/` (repository root, needed for npm workspaces) |
| Build command | `npm ci && npm run build:web` |
| Deploy command | `npm exec --no -- wrangler deploy --config apps/web/wrangler.jsonc` |
| Build watch paths | `apps/web/**`, `packages/contracts/**`, `package.json`, `package-lock.json`, `.nvmrc` |
| Build variable | `VITE_API_URL=https://api.melofuse.app` |
| Node version | from `.nvmrc` (22) |

### 3.3 HTTP → HTTPS

`http://melofuse.app/` redirects to `https://` with a `301`
via a **scoped** Cloudflare Redirect Rule on the zone:

| Field | Value |
|---|---|
| When incoming requests match | `(http.host eq "melofuse.app" and not ssl)` |
| Target URL (dynamic) | `concat("https://melofuse.app", http.request.uri.path)` |
| Status | `301` |
| Preserve query string | enabled |

The target uses `http.request.uri.path`: `http.request.uri` already contains
the query string, which "Preserve query string" appends on its own.

Keep zone-wide "Always Use HTTPS" **off** and use this scoped rule instead.
`api.melofuse.app` is DNS only, so no Cloudflare rule applies to it: Railway's
edge redirects its plain HTTP requests.

The rule is zone configuration managed in the Cloudflare dashboard. It is not
part of `wrangler.jsonc`, and the Wrangler OAuth credentials (`zone:read`)
cannot create or change it. Verify it from outside:

```sh
curl -sI 'http://melofuse.app/create/discover?a=1&b=two'
# HTTP/1.1 301 Moved Permanently
# Location: https://melofuse.app/create/discover?a=1&b=two
```

`VITE_API_URL` is a **build** variable, not a runtime variable: Vite compiles
it into the bundle. A production build fails when it is missing, not an
absolute origin (no path, query or trailing slash), or not `https` (plain
`http` is accepted only for `127.0.0.1` / `[::1]` local builds)
(`apps/web/config/api-url.ts`). The only other `VITE_*` variable is the optional
`VITE_AI_CREATION_ENABLED` (see [AI service](#19-ai-service)); never
put a secret in a `VITE_*` variable.

## 4. API (Railway)

### 4.1 Infrastructure as Code (`.railway/railway.ts`)

Railway Config as Code (`railway.json` / `railway.toml`) is deprecated: new
services cannot opt into it and it stops being read on 2026-12-01. Melofuse
uses Railway **Infrastructure as Code** instead. `.railway/railway.ts`
(authored with the `railway/iac` entrypoint of the `railway` npm package,
pinned as a root devDependency) declares:

| Resource | Declared settings |
|---|---|
| `postgres` | Railway PostgreSQL database (`postgres()` helper) |
| `redis` | Railway Redis database (`redis()` helper) |
| `api` | Source `github("camilasabino/melofuse", { branch: "main" })`, repository root as build context; builder `RAILPACK`; build `npm run build:api`; watch patterns `apps/api/**`, `packages/contracts/**`, `package.json`, `package-lock.json`, `.nvmrc`, excluding `apps/api/README.md` and `packages/contracts/README.md`; pre-deploy `npm run prisma:deploy -w @melofuse/api`; start `npm run start:prod -w @melofuse/api`; health check `/api/health`, timeout 120 s; 1 replica; restart policy omitted (Railway stores the default as `null`; 5 retries); `RAILPACK_NODE_NPM_INSTALL=npm ci`; `PORT=8080`; non-secret variables; `DATABASE_URL`/`REDIS_URL` as typed references to the databases; secrets as `preserve()`; access gates `GUEST_SPOTIFY_ACCESS_ENABLED=false`, `GUEST_TRANSFER_ENABLED=false`, `SPOTIFY_ALLOWED_USER_IDS` as `preserve()` (section 21); AI integration: `AI_SERVICE_URL=http://ai.railway.internal:8000`, `AI_SERVICE_TOKEN` as `preserve()` |
| `ai` | Source `github("camilasabino/melofuse", { branch: "main", rootDirectory: "apps/ai" })` with no `checkSuites`; builder `RAILPACK`; watch patterns `apps/ai/**`, excluding `apps/ai/README.md`; start `python -m app.server`; health check `/health`; region `sfo` with 1 replica; draining 30 s; non-secret variables `AI_SERVICE_ENV`, `PORT`, `AI_PROVIDER`, `AI_MODEL`; `AI_PROVIDER_API_KEY`, `AI_SERVICE_TOKEN`, and the telemetry variables of section 19.9 as `preserve()` |

`PORT=8080` is set explicitly; when adding the custom domain in the
dashboard, target port 8080 so the domain and the port Nest listens on match.

Settings the IaC helpers cannot represent cleanly are dashboard
configuration (see the sections referenced):

- Custom domain `api.melofuse.app` (target port 8080):
  `railway config plan` rejects custom-domain registration ("Custom-domain
  registration is not supported by Railway configuration. Add … in the
  dashboard, then run railway config pull"). Add it in the dashboard. Railway
  suggests `railway config pull` afterwards; it rewrites the authoring file,
  so run it only on a clean working tree and review the diff before keeping
  it (or keep the file unchanged if `plan` shows no removal of the domain).

- Redis start command (`redis()` accepts only a region). The 512 MiB
  container cap is set on the returned database node's `deploy.limitOverride`,
  because `DatabaseNode` includes `DeployConfig` even though the helper's
  options do not. See [Redis](#6-redis).
- PostgreSQL volume size (`postgres()` exposes no volume options) — applied
  through the same API, see
  [PostgreSQL](#7-postgresql-prisma-migrations-and-backups).
- Secret and dashboard-owned values (`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`,
  `JWT_SECRET`, `LASTFM_API_KEY` and `AI_SERVICE_TOKEN` on `api`;
  `AI_PROVIDER_API_KEY`, `AI_SERVICE_TOKEN`, and the telemetry variables of
  section 19.9 on `ai`): declared with `preserve()`, so IaC never writes,
  deletes, or prints them.
- The absence of a public domain and TCP proxy on `ai`. Undeclared
  networking is left unmanaged by `plan`/`apply`, and empty
  `serviceDomains`/`customDomains` maps do not enforce anything either (a
  read-only plan with `customDomains: {}` on `api` does not propose removing
  its custom domain). Verify it in the dashboard or in
  `railway environment config --json` (the `ai` entry has no `networking`
  key).
- The generated `*.up.railway.app` service domain, used temporarily for the
  first smoke tests.

Validation and workflow (Railway CLI ≥ 5.42.1, logged in, run from the
repository root linked to the project):

```sh
npm run check:railway   # offline: type-checks .railway/railway.ts against railway/iac
railway link            # link the repository to the Railway project
railway config plan     # read-only: diff of desired vs live environment
railway config apply    # applies after confirmation; destructive changes need extra confirmation
```

Never apply a plan that deletes resources or variables you did not intend to
remove. `plan` compares the file with the *live* environment, so review it
before every apply, especially after dashboard-only changes.

### 4.2 Configuration outside IaC: staged changes through the Public GraphQL API

`railway environment edit --service-config …` returned "No changes to apply"
for these settings (the staged patch stayed empty), so they were applied
with Railway's Public GraphQL API through the CLI (`railway api`), using the
environment config paths defined by Railway's official schema
(`https://backboard.railway.com/schema/environment.schema.json`):

1. `environmentStageChanges(environmentId, input, merge: true)` with an
   `EnvironmentConfig` patch, for example
   `services.<redis service id>.deploy.startCommand`,
   `volumes.<postgres volume id>.sizeMB`.
   The Redis container memory cap now lives on the database node in
   `.railway/railway.ts` (section 4.3), not in this patch.
2. `environmentStagedChanges(environmentId)` to review the staged patch; it
   must contain only the intended service.
3. `environmentPatchCommitStaged(environmentId, commitMessage)` to commit
   once (one deploy of the affected service).

Resolve the IDs with `railway environment config --json` (read-only) at the
time of the change; they are intentionally not recorded here. The dashboard
(service → Settings / Backups) is an equivalent alternative.

### 4.3 IaC drift and the apply rule

`railway/iac` 3.11.0 can represent the current production shape, with two
limits in the helpers:

- `ServiceSource` has optional `checkSuites` and no autodeploy field.
  `github()` copies `checkSuites` onto the source when it is passed.
  Omitting it leaves the deployment triggers untouched. The authoring file
  omits it on `api` and `ai`. `railway config plan` does not mention
  `checkSuites`. Setting `checkSuites: true` is what makes a later plan
  write Wait for CI back and can recreate the GitHub trigger, which turns
  autodeploy on. `apps/api/src/config/railway-iac.spec.ts` and
  `scripts/railway-deploy.test.mjs` reject any `checkSuites` in the file.
- `redis()` accepts only a region. The returned `DatabaseNode` still has
  `deploy`, so the 512 MiB cap is assigned there
  (`limitOverride.containers.memoryBytes = 536870912`). The Redis start
  command stays outside the file (section 6). The plan does not remove it.

`restartPolicyType` is omitted on `api`. Railway stores the default
`ON_FAILURE` policy as `null` and keeps the declared 5 retries. Declaring
`ON_FAILURE` makes every plan rewrite `null` to that string, and the next
read stores `null` again.

`railway config plan` for this file reports no changes. Applying that empty
plan does not recreate a trigger, restore Wait for CI, delete the `ai`
telemetry variables, or remove the Redis memory cap. Review the plan before
every apply anyway. Do not apply one that writes `source.checkSuites`,
removes the Redis 512 MiB limit or the start command (section 4.2), or
deletes a `preserve()` variable. A plan that proposes deleting the `ai`
service or the `api` variables `AI_SERVICE_URL` / `AI_SERVICE_TOKEN` means
the authoring file is out of date; never apply it.

### 4.4 First-time setup

1. Create an empty Railway project and link the repository:
   `railway init --name melofuse --workspace "<workspace>"` (creates the
   project and links the current directory to its `production` environment).
   Make sure the Railway GitHub app can access `camilasabino/melofuse`, and
   that `main` already contains `.railway/railway.ts` and the `build:api`
   script before applying (the created service deploys `main`).
2. `railway config plan`, review, then `railway config apply`: creates
   `postgres`, `redis`, and `api` with the settings above.
3. In the dashboard, set the four preserved secrets on `api` (sealed).
   Apply every staged variable change: a deploy triggered by the first
   applied variable does not pick up variables added afterwards.
4. Configure Redis ([section 6](#6-redis)) and the PostgreSQL volume size
   ([section 7](#7-postgresql-prisma-migrations-and-backups)) as in
   section 4.2.
5. Generate a temporary `*.up.railway.app` domain for `api` if needed for
   the first checks.
6. Dashboard → `api` → Networking → add custom domain
   `api.melofuse.app` (port 8080). Create the `CNAME` (DNS only)
   with the target Railway shows, and wait for the certificate.
7. Run `railway config plan` again: it must show only the known drift of
   section 4.3. If it proposes removing the generated domain or any setting
   applied outside IaC, do not apply those changes.
8. After the custom-domain and client-IP smoke tests pass (section 13),
   remove the generated domain.

### Build and start

| Phase | Command |
|---|---|
| Install | `npm ci` (`RAILPACK_NODE_NPM_INSTALL=npm ci`; without it Railpack runs `npm install`) |
| Build | `npm run build:api` = contracts `tsc` → `prisma generate` → `nest build` |
| Pre-deploy | `npm run prisma:deploy -w @melofuse/api` (`prisma migrate deploy`) |
| Start | `npm run start:prod -w @melofuse/api` (`node dist/main`) |
| Health check | `GET /api/health` (timeout 120 s) |

- `dist/` is never committed; every build compiles `@melofuse/contracts`
  from source before the API, so no stale local `dist` can leak in.
- `prisma` is a devDependency used by the pre-deploy command. Do not enable
  dev-dependency pruning in Railpack.
- The API listens on `PORT` (8080, set in IaC).
- `enableShutdownHooks()` closes the HTTP server, Prisma and Redis on
  `SIGTERM` during redeploys. In-flight generations that outlive the drain are
  cut; their concurrency permits expire after the 30 s lease.
- A Mix or Discover generation stops starting provider requests when its client
  disconnects. Create with AI stops only on an explicit cancel, which reaches a
  running attempt only with a single API replica.

### 4.5 Health check semantics

`GET /api/health` returns:

- `200 {"status":"ok","database":"up"}` when PostgreSQL answers `SELECT 1`;
- `503 {"status":"unavailable","database":"down"}` otherwise.

Redis, Spotify, Last.fm, and Soundiiz are deliberately not checked: a
temporary outage of an optional dependency must not block a deploy. Railway
uses the health check only during deploys (new version receives traffic after
the first `2xx`).

### 4.6 Railway SSH

`railway ssh -s <service> -- <command>` runs commands inside a service
without any public networking; it is how Redis and PostgreSQL settings are
verified. It authenticates with an explicitly registered public key:

```sh
railway ssh keys add --key ~/.ssh/id_ed25519.pub --name "Camila Mac"
```

On first use, OpenSSH must trust the SSH gateway host (`ssh.railway.com`).
Verify the host key when adding it to `known_hosts` (for example compare the
fingerprint from `ssh-keyscan ssh.railway.com | ssh-keygen -lf -` against a
second, independent network or Railway's documentation); do not treat a
fingerprint copied from an earlier session as permanently trusted. Never add
private key material to the repository or to logs.

### 4.7 Cost controls

- Workspace plan: **Hobby**.
- Workspace usage limits (`railway usage limit status`): soft alert
  **USD 7**, hard limit **USD 10** as of 16 December 2026, set with
  `railway usage limit set --target workspace --soft 7 --hard 10`. The limit is
  per workspace: every project in it counts against it and stops with it.
- The hard limit **intentionally stops workloads** when it is reached; raise
  it deliberately before it becomes a production outage.
- The separate Railway Agent limit is not part of this configuration.

### 4.8 Current production state (Railway, `production`)

| Service | State |
|---|---|
| `api` | Railpack with `npm ci`, Node 22, 1 replica, `PORT=8080`, private connections to PostgreSQL and Redis, custom domain `api.melofuse.app` **ACTIVE** on port 8080 (the generated Railway domain was removed), `/api/health` 200, `AI_SERVICE_URL=http://ai.railway.internal:8000`, `AI_SERVICE_TOKEN` sealed, `CLIENT_IP_SOURCE=railway-x-forwarded-for`, `GUEST_SPOTIFY_ACCESS_ENABLED=false`, `GUEST_TRANSFER_ENABLED=false` (section 21.1), `CLIENT_IP_DIAGNOSTICS` not set |
| `postgres` | PostgreSQL 18.6, 5 GB volume, private networking only (no public domain, no public TCP proxy), no Railway backups or PITR on Hobby; backups by manual `pg_dump` (section 7) |
| `ai` | Railpack (Python 3.13, `uv`), root `apps/ai`, 1 replica in `sfo`, draining 30 s, `python -m app.server` on `PORT=8000`, `/health` 200, `AI_SERVICE_ENV=production`, `AI_PROVIDER=openai`, `AI_MODEL=gpt-5.6-luna`, `AI_PROVIDER_API_KEY` and `AI_SERVICE_TOKEN` sealed, private networking only (no public domain, no TCP proxy) |
| `redis` | 512 MiB container memory limit, `maxmemory` 256 MiB, `noeviction`, RDB and AOF disabled, authenticated, private networking only (no public domain, no public TCP proxy) |

### 4.9 GitHub source (no deployment trigger)

`api` and `ai` stay connected to GitHub. Autodeploy is off, and there is no
deployment trigger on either service. Observed on 13 December 2026: turning
automatic deployments off deletes those triggers and their `checkSuites`
values. The repository, branch, root directory, and watch patterns stay.
Wait for CI does not.

| Field | `api` | `ai` |
|---|---|---|
| Provider | `github` | `github` |
| Repository | `camilasabino/melofuse` | `camilasabino/melofuse` |
| Branch | `main` | `main` |
| Environment | `production` | `production` |
| Wait for CI (`checkSuites`) | absent | absent |
| Watch patterns | `apps/api/**`, `packages/contracts/**`, `package.json`, `package-lock.json`, `.nvmrc`, `!apps/api/README.md`, `!packages/contracts/README.md` | `apps/ai/**`, `!apps/ai/README.md` |

A push to `main` does not deploy these services. "Deploy Railway"
(section 4.10) is the only deployer. It deploys a service only when the tree
diff from the active deployment touches that service's watch patterns. A
commit outside those patterns does not create a Railway deployment for that
service. Do not recreate a trigger and do not widen the watch patterns to
force a deploy. Use the workflow, or `railway deployment redeploy` when a
rebuild of unchanged sources is needed.

An empty trigger list is the expected production state. Read it with:

```sh
railway api 'query { project(id: "<projectId>") { deploymentTriggers { edges { node { id branch provider repository checkSuites serviceId environmentId } } } } }'
```

### 4.10 Explicit Railway deploy

`.github/workflows/deploy-railway.yml` ("Deploy Railway") is the production
deployer for `api` and `ai`. It reconciles each service from the SHA of its
active successful deployment to the exact SHA Melofuse CI validated. The
repository variable `MELOFUSE_RAILWAY_DEPLOY_ENABLED` is `true`. With any other value,
including an unset variable, the job is skipped and the script exits before
it calls GitHub or Railway. `.railway/railway.ts` describes those GitHub
sources without `checkSuites`. There is no autodeploy field to set.
Applying the current plan does not create a trigger (section 4.3).

**Deployment gate.** A service deploys
only when the "CI" workflow (`.github/workflows/ci.yml`) concluded `success`
for that full SHA, the run was a `push` to `main`, and the SHA is still an
ancestor of `origin/main`. The aggregate `CI` job is inside that workflow, so
a failed, cancelled, or unexpectedly skipped required suite keeps the
conclusion off `success`. These checks keep running and are not the Railway
deployment gate: CodeQL, Dependabot version updates, Dependabot
security updates, Deploy Web, and suites from other GitHub Apps. The
cutover below is what made that the gate. Merging the workflow file did not.

Railway still builds the connected GitHub commit. The workflow calls
`serviceInstanceDeployV2` with `commitSha` and then polls that deployment. The
service keeps its Railpack build, pre-deploy command, health check, replicas,
and draining settings. The script does not upload a workspace, does not run
`railway up`, and does not cancel, stop, or remove a deployment.

**Reconciliation, per service.** The diff is `git diff` between the active
deployment's commit and the candidate SHA: the tree difference, not
the last commit and not the push range. A change that is still present in the
candidate is included when an intermediate deployment was skipped, cancelled,
or failed, including when the candidate's own commit does not touch the
service. Watch patterns are the ones in `.railway/railway.ts`, including the
README exclusions. `apps/ai/.env.example` matches `apps/ai/**`.

The script deploys that candidate when the diff touches the service, CI for
that SHA is green, and no newer deployment is already active or in progress.
A later SHA on `main` with green CI is not, by itself, a reason to skip: that
later run reconciles its own range when it holds the lock. GitHub keeps one
running job and one pending job in `deploy-railway-api` and
`deploy-railway-ai`. A newer pending job replaces the previous pending job.
`cancel-in-progress` is false, so a running pre-deploy migration is not
cancelled. The job that survives diffs from the active deployment through its own
SHA, which still contains the replaced commits. An older SHA does not deploy
over a newer active deployment or a newer in-progress deployment. An
in-progress deployment of the same SHA is polled instead of creating another.
An in-progress deployment is not ignored because its commit is older than the
active one, including when it is still queued. Railway does not cancel a
queued deployment of the same service when a newer one is already active, and
a deployment that later leaves that queue becomes the active deployment.
The job polls the queued deployment to a terminal status and computes the
plan again. It does not cancel it. If that deployment is then the active one,
the candidate is reconciled against its commit before the lock is released.
If the poll times out or the wait limit is reached, the job stops without
deploying and without cancelling that deployment.

Each poll is capped at 20 minutes, with a 15 second interval. The job timeout
is 45 minutes so one waited deployment and the deployment this job starts can
each use that cap. The lock is the concurrency group, held until the polled
deployment reaches a terminal status or the cap.

**Fail closed.** The script does not deploy when the active deployment is
missing or has no full `meta.commitHash`, when GitHub or Railway returns an
HTTP error, a non-JSON body, or a GraphQL `errors` array (even with HTTP 200),
when the candidate and the baseline have diverged, or when `git` cannot
answer ancestry. The baseline is `serviceInstance.activeDeployments` for that
service and environment. Every row must be `SUCCESS` with a full
`meta.commitHash`, and every row must name the same commit. Replicas of that
commit are one baseline. An empty list is an unknown baseline. Two active
commits, a non-SUCCESS row, or an unreadable hash is unreadable, which covers
the overlap while a rollback is still promoting. A historical `SUCCESS` is
not the baseline, including one whose `createdAt` is later than the
deployment a rollback left active. A mutation is sent at most once. If the response is missing, malformed, or the
connection drops, the script lists deployments again and adopts the single
in-progress or SUCCESS deployment for that SHA. If it cannot find exactly
one, it stops without sending the mutation again.

`workflow_dispatch` takes a full SHA and runs the same checks again: the SHA
must be on `main`, and a push of "CI" for that SHA must have concluded
`success`. The repository variable must already be `true`. Dispatch does not
bypass the flag, the branch, or CI.

The Railway credential is a project token for the production environment,
sent only on the "Reconcile the service" step as `Project-Access-Token`.
GitHub's token is used only to read the CI run. Logs are one JSON line with
the service, action, reason, SHA, deployment id, and status. The script does
not print the token, variable values, or response bodies. A project token can
also read that environment; the workflow does not call any variable or log
API. Service and environment ids are repository variables, not secrets.

**Cutover, completed 13 December 2026.** The first catch-up was a
`workflow_dispatch` of `5f9d0c9aebcb8695b4d6fe8770e26a5fd8adae01`, the `main`
SHA whose "CI" push had concluded `success`. One deployment of that SHA per
service carried the commits whose earlier Railway deployments had been
skipped. Do not replay those SHAs.

1. The latest "Deploy Railway" run on `main` had skipped because
   `MELOFUSE_RAILWAY_DEPLOY_ENABLED` was not `true`, while autodeploy and Wait for CI
   were still on.
2. A project token scoped to the production environment is stored as the
   Actions secret `MELOFUSE_RAILWAY_TOKEN`. It is not an account or workspace token.
3. Repository variables `MELOFUSE_RAILWAY_PROJECT_ID`, `MELOFUSE_RAILWAY_ENVIRONMENT_ID`,
   `MELOFUSE_RAILWAY_API_SERVICE_ID`, and `MELOFUSE_RAILWAY_AI_SERVICE_ID` are set.
4. Automatic deployments were disabled for `api` and `ai` without
   redeploying (the setting was staged, then confirmed with Alt held so the
   running deployment stayed). That action deleted both deployment triggers
   and their `checkSuites` values. The GitHub repository, branch `main`,
   root directory, and watch patterns stayed connected. Wait for CI did not.
   This cutover accepts that result. Do not turn Wait for CI back on to keep
   the workflow as the only deployer.
5. `railway config plan` was reviewed and not applied. The authoring file
   had no "autodeploy off" field, and it still set `checkSuites: true`, so
   that plan proposed writing `source.checkSuites` back. The file now omits
   `checkSuites` (section 4.3). Applying a plan that sets it can recreate
   the GitHub trigger and turn autodeploy back on.
6. `MELOFUSE_RAILWAY_DEPLOY_ENABLED` was set to `true` only after autodeploy was off.
   Setting it earlier would have added a second deployer.
7. The catch-up above deployed that CI SHA once per service.
8. Both deployments reached `SUCCESS`. They were not left `WAITING` or
   `SKIPPED`. If a later deployment is created and then skipped or left
   `WAITING`, stop. Do not send the mutation again. Roll back as below.

**Rollback.**

1. Set `MELOFUSE_RAILWAY_DEPLOY_ENABLED` to a value other than `true`. Jobs that have
   not started no-op. A job that has already started keeps the concurrency
   lock until Railway reaches a terminal status; do not cancel it, because
   the API pre-deploy command may be migrating.
2. Re-enable autodeploy for `api` and `ai`. Then read `deploymentTriggers`
   and confirm each service has its GitHub trigger again with
   `checkSuites: true`. That check is required: disabling autodeploy removes
   the triggers, so Wait for CI returns only when re-enabling autodeploy
   recreates them. If the triggers are still absent, the previous gate is
   not restored.
3. To undo a SHA the workflow already shipped, roll back that service in the
   Railway dashboard to the previous successful deployment (section 15). Do
   not `railway config apply` as part of this rollback.

## 5. Client IP, `CLIENT_IP_SOURCE` and `TRUST_PROXY`

Rate limits and generation concurrency key anonymous callers by client IP
(authenticated callers by user ID). Two settings are involved, and they are
separate concerns:

- `CLIENT_IP_SOURCE` selects where the anonymous client IP comes from.
- `TRUST_PROXY` only configures Express proxy trust (`req.ip`,
  `req.protocol`); in production it is no longer used for client identity.

Measured on Railway public networking (first on a temporary
`*.up.railway.app` domain with hashed diagnostics, then re-verified on the
final `api.melofuse.app` custom domain; Wi-Fi and cellular
clients, HTTP/1.1 and HTTP/2):

| Signal | Observed |
|---|---|
| `X-Forwarded-For` | Always two entries: `[client, Railway edge proxy]`. Client-supplied values are discarded by the edge. |
| `X-Forwarded-For[0]` | The real client IP, stable across new and reused connections |
| `X-Forwarded-For[1]` (= `req.ip` with `TRUST_PROXY=1`) | A Railway edge-proxy address from a small per-region pool; varies between connections |
| Socket peer | Another internal address that changes per connection |
| `X-Real-IP` | Overwritten by the edge with the real client IP |

With `TRUST_PROXY=1` alone, one client was split across several limiter
identities, so opening new connections bypassed the limits.

Production therefore sets `CLIENT_IP_SOURCE=railway-x-forwarded-for`:

- the identity is the **left-most** `X-Forwarded-For` entry, trimmed and
  normalized; the entry count and the proxy chain are not walked;
- a missing, empty, or invalid first entry maps to one shared `unknown`
  identity and logs `request_limit.invalid_client_ip` (throttled); there is
  no fallback to `req.ip` or the socket address;
- `TRUST_PROXY` stays `1`. `TRUST_PROXY=true` is rejected at startup; `false`
  is rejected in production. `CLIENT_IP_SOURCE` is required in production
  (`express` or `railway-x-forwarded-for`); outside production it defaults to
  `express`.

Assumptions and limits:

- The API is reachable publicly only through the Railway edge (generated
  domain or DNS-only custom domain), which rewrites `X-Forwarded-For`.
- Private network: another service in the same Railway project could reach
  the API without the edge and set `X-Forwarded-For`. Only our own services
  run there, and they must not call public endpoints.
- Re-run the client-IP smoke test (section 13) after any networking change,
  including adding the custom domain.

Empirical result on the final custom domain: one client, repeated requests
over separate connections and over one reused HTTP/2 connection, consumed a
single limiter bucket; forged `X-Forwarded-For` (single and multi-entry) and
forged `X-Real-IP` did not create a fresh identity; every
`request_limit.rejected` line carried the same identity hash. A client on a
different network got its own bucket, and the hash matched
`sha256("ip:<public IP>")` truncated to 12 characters.

If the API is ever proxied through Cloudflare, revisit this section: the
left-most entry would no longer be written by the Railway edge alone.

## 6. Redis

Used for fixed-window rate limits, generation concurrency leases, and the
search/catalog cache. Every limiter and cache key has a TTL, so any
`volatile-*` or `allkeys-*` eviction policy could silently drop live limiter
counters or leases. The only safe policy is `noeviction`.

Live configuration. The container memory cap is declared on the database
node in `.railway/railway.ts` (`deploy.limitOverride.containers.memoryBytes`).
`redis()` itself accepts only a region, so the start command is still
applied as in section 4.2:

| Setting | Value |
|---|---|
| Railway service memory limit | 512 MiB (`deploy.limitOverride.containers.memoryBytes = 536870912`), declared on the database node |
| `maxmemory` | 256 MiB (`268435456`), about 50 % of the limit, leaving room for allocator fragmentation, client buffers, and the modules bundled with Redis 8 |
| `maxmemory-policy` | `noeviction` |
| `save` | empty (RDB disabled) |
| `appendonly` | `no` (AOF disabled) |
| Networking | private only, password-authenticated (`REDIS_PASSWORD`, used by `REDIS_URL`) |

Local Docker Compose and CI stay on `redis:7-alpine`. The `redis()` helper
does not declare a version in `.railway/railway.ts`; production is Redis 8 as
operated here. ioredis talks to both. Persistence stays as it is: AOF on for
the local cache volume, RDB and AOF off in production. Do not treat a Redis
major bump as a routine image update.

The start command keeps the Railway template bootstrap (volume cleanup,
image entrypoint, `--requirepass $REDIS_PASSWORD`, data directory) and only
replaces the persistence flags and adds the memory settings:

```sh
/bin/sh -c "rm -rf $RAILWAY_VOLUME_MOUNT_PATH/lost+found/ && exec docker-entrypoint.sh redis-server --requirepass $REDIS_PASSWORD --save '' --appendonly no --maxmemory 256mb --maxmemory-policy noeviction --dir $RAILWAY_VOLUME_MOUNT_PATH"
```

(The template's original command used `--save 60 1`, i.e. RDB snapshots.)
The `redis-volume` stays attached because the database helper owns it, but
nothing is persisted to it.

Verify through Railway SSH (never print the password):

```sh
railway ssh -s redis -- sh -c 'redis-cli -a "$REDIS_PASSWORD" --no-auth-warning CONFIG GET maxmemory; redis-cli -a "$REDIS_PASSWORD" --no-auth-warning CONFIG GET maxmemory-policy; redis-cli -a "$REDIS_PASSWORD" --no-auth-warning CONFIG GET save; redis-cli -a "$REDIS_PASSWORD" --no-auth-warning CONFIG GET appendonly; cat /sys/fs/cgroup/memory.max'
```

Expected: `268435456`, `noeviction`, empty `save`, `appendonly no`,
`536870912`. An unauthenticated `redis-cli PING` must answer `NOAUTH`.
When Redis restarts, the API logs `Redis error: connect ETIMEDOUT` and
reconnects on its own within seconds.

Behavior at the limit: writes fail with `OOM`. The cache falls back to
process memory; `search` and `similar` stay available (fail-open);
`resolve`, generation, generation concurrency, and `transfer` return
`503 SERVICE_UNAVAILABLE` (fail-closed). Watch `used_memory` and the
`request_limit.store_unavailable` warnings; if the cache ever crowds the
limiter out, move the limiter to its own Redis instance.

Persistence is not required: a restart only resets rate-limit windows and
leases and empties the cache. It also drops Create with AI sessions and, once
previews ship, Spotify previews and their save outcomes (see
[section 20.3](#203-redis-keys-ttl-and-memory)).

Connection: `REDIS_URL` references `redis.env.REDIS_URL` in IaC (private host, no TLS on the
WireGuard private network). One ioredis client per API instance. If ioredis
cannot resolve the private host (IPv6-only private DNS in older Railway
environments), append `?family=0` to `REDIS_URL`.

## 7. PostgreSQL, Prisma migrations and backups

- `DATABASE_URL` references `postgres.env.DATABASE_URL` in IaC (private host).
- Production runs **PostgreSQL 18.6** (Railway `postgres()` helper). Local
  Docker Compose and CI use `postgres:18-alpine`. Compose mounts a dedicated
  `melofuse_pg18_data` volume at `/var/lib/postgresql` (PG 18 `PGDATA` is
  `/var/lib/postgresql/18/docker`). Keep new migrations portable.
- Current state: 5 GB volume, private networking only (no public TCP proxy),
  Railway Hobby plan, no Railway volume backups, PITR unavailable.
- **Resizing:** in this project, resizing `postgres-volume` from 500 MB to
  5 GB restarted the PostgreSQL service (even with deploys skipped on the
  commit). Treat future production resizes as potentially disruptive and do
  them in a controlled window.
- Migrations run only through `prisma migrate deploy` in Railway's
  pre-deploy command: once per deploy, in a separate container, before the
  new version receives traffic. A failing migration aborts the deploy and the
  previous version keeps serving.
- Never run `prisma migrate dev`, `prisma db push`, or `prisma migrate reset`
  against production.
- **Expand/contract:** the previous version keeps serving while the
  pre-deploy runs, so every migration must be compatible with the currently
  deployed code. Add columns/tables first (nullable or with defaults), deploy
  code that uses them, and remove old columns in a later release.
- There are no down migrations. Recovery from a bad migration is a forward
  fix or a restore.

### Backups

On this account the Railway dashboard (`postgres` → Backups) states:
"Creating backups and enabling point-in-time recovery (PITR) are only
available for customers on the Pro plan." The workspace is on **Hobby**, so
there are **no scheduled volume backups, no manual Railway volume backups,
and no PITR**. Backups are logical dumps taken from a local machine.

#### Required: dump before any deploy that contains a migration

Run this before pushing any change that adds a Prisma migration (the
pre-deploy runs `prisma migrate deploy` automatically). Requirements: Railway
CLI logged in and linked to the project, and a local `pg_dump` whose major
version is **≥ 18** (the server runs PostgreSQL 18.6).

1. Terminal 1 — open a private tunnel over Railway SSH (no public TCP proxy is
   created; it stays open until Ctrl+C):

   ```sh
   railway connect postgres --tunnel-only --port 55432
   ```

2. Terminal 2 — back up with the script, which writes the dump and its manifest
   (section 26.3) to a private directory outside the repository and outside
   Railway. `railway run -s postgres` injects `PGUSER`, `PGPASSWORD` and
   `PGDATABASE` from the `postgres` service into the command without printing
   them; the script never takes credentials as arguments:

   ```sh
   railway run -s postgres -- env PGHOST=127.0.0.1 PGPORT=55432 \
     apps/api/scripts/backup/backup-database.sh --output-dir "$HOME/Backups/melofuse"
   ```

3. The script already checks that the archive is non-empty and readable
   (`pg_restore --list`) and removes everything it wrote if any step fails. Look
   at the two files it prints: `*.dump` and `*.manifest.json`.

4. Only then push the change that triggers `prisma migrate deploy`.
5. Close the tunnel (Ctrl+C in terminal 1).

A dump taken before deletion coverage began (section 26.2) has no manifest and
is **not** restorable with the procedure of section 26.4; keep it only as the
deploy-time safety copy and dispose of it under section 23.7.

Dumps contain account data and Spotify tokens. Section 23.7 sets the policy:
encrypted, owner-only permissions, outside cloud sync and Time Machine, deleted
within 5 days. Never paste `railway run … printenv` output anywhere.

#### Restore drill (never against production)

Verifies that a dump is actually restorable. Do it before the initial public
release, periodically afterwards, and whenever the backup procedure changes.
It uses a disposable local PostgreSQL 18 container:

```sh
docker run --rm -d --name melofuse-restore-drill \
  -e POSTGRES_PASSWORD=restore-drill -p 55433:5432 postgres:18
sleep 5
export PGPASSWORD=restore-drill
createdb --host=127.0.0.1 --port=55433 --username=postgres restore_drill
pg_restore --host=127.0.0.1 --port=55433 --username=postgres \
  --dbname=restore_drill --no-owner --exit-on-error "$DUMP"
psql --host=127.0.0.1 --port=55433 --username=postgres --dbname=restore_drill \
  -c 'SELECT migration_name FROM _prisma_migrations;' \
  -c 'SELECT count(*) AS users FROM users;'
unset PGPASSWORD
docker rm -f melofuse-restore-drill
```

The restored database must contain every applied migration and plausible row
counts. Restoring into production is not part of the drill; a real restore
is a separate, deliberate recovery operation with its own procedure (section
26.4). The drill of section 26.9 exercises that procedure end to end.

#### Future upgrade path (not part of M10)

If Melofuse later stores data whose loss has a higher impact, options are:

- Railway **Pro**, for native volume backups and PITR;
- an automated offsite `pg_dump` (a scheduled Railway service that writes
  dumps to external object storage).

Redis needs no persistence or backups: it holds only cache, rate-limit and
concurrency state.

Losing data costs users a re-login and their Library/Stats history.

## 8. Environment variables

Non-secret API variables are declared in `.railway/railway.ts`. Secrets are
set in Railway service variables (sealed) and declared there with
`preserve()`. The web variable is a Cloudflare build variable. No secret value belongs in the repository.

### 8.1 Frontend (build variables)

Both are Vite build variables compiled into the bundle. The live frontend is
built by `.github/workflows/deploy-web.yml` (section 3.1), so their production
values are the `env` of its `npm run build:web` step, not Cloudflare
dashboard variables.

| Variable | Required | Secret | Value |
|---|---|---|---|
| `VITE_API_URL` | Yes (build fails otherwise) | No, public | `https://api.melofuse.app` |
| `VITE_AI_CREATION_ENABLED` | No (production builds hide `/create/ai` unless it is `true`) | No, public | `true` |

### 8.1.1 GitHub Actions secrets and variables (repository level)

| Name | Kind | Required for | Notes |
|---|---|---|---|
| `MELOFUSE_CLOUDFLARE_API_TOKEN` | Secret | `deploy-web.yml` | Scoped token, **not** account-wide (see below) |
| `CLOUDFLARE_ACCOUNT_ID` | Repository **variable** (`vars`, not `secrets`) | `deploy-web.yml` | Not a credential — it grants no access by itself, it just tells Wrangler which account to target. Kept out of `wrangler.jsonc` only so the workflow stays copy-pasteable |

Creating `MELOFUSE_CLOUDFLARE_API_TOKEN` (Cloudflare dashboard → **Manage Account** →
**Account API Tokens** → **Create Token** → custom token):

- Scope: **Specified Workers** → select `melofuse-web` only (Cloudflare's
  granular Workers authorization, GA September 2026 — not the older
  account-wide "Workers Scripts" permission group).
- Role: **Editor** — allows reading, updating, deploying and renaming an
  existing Worker (script content, settings, versions, deployments); cannot
  create or delete Workers, cannot touch other Workers on the account.
- No Zone / `Workers Routes` permission is needed: the custom domain
  (`melofuse.app`) is already configured in the Cloudflare
  dashboard, and per Cloudflare's docs, "after a Route or Custom Domain is
  configured, you can deploy new Worker versions with only `Editor` access,
  as long as the deployment does not add, update, or remove that connection."
  `deploy-web.yml` only runs `wrangler deploy` with the existing
  `wrangler.jsonc`; it never changes routes or the custom domain, so `Editor`
  scoped to this one Worker is the complete minimum.
- This intentionally supersedes the account-wide `Workers Scripts: Edit` +
  zone `Workers Routes: Edit` token described in an earlier draft of this
  document — that was the pre-granular-authorization model and grants far
  more than this pipeline needs.

`MELOFUSE_CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are only referenced by the
`deploy` job in `deploy-web.yml`, which never runs for `pull_request` events —
PR runs only exercise `ci.yml`, which has no access to either.

### 8.2 API non-secret configuration (Railway)

| Variable | Required | Production value / notes |
|---|---|---|
| `NODE_ENV` | Yes | `production` (enables validation, fail-closed limits, disables Swagger) |
| `PORT` | Yes | `8080` (set in IaC; matches the custom-domain port) |
| `FRONTEND_URL` | Yes | `https://melofuse.app` — https origin, no trailing slash; drives CORS, the origin/CSRF guard, and OAuth redirects |
| `SPOTIFY_CLIENT_ID` | Yes | Server-side only |
| `SPOTIFY_REDIRECT_URI` | Yes | `https://api.melofuse.app/api/auth/spotify/callback` |
| `SPOTIFY_SCOPES` | Yes | `playlist-read-private playlist-modify-public playlist-modify-private ugc-image-upload user-read-playback-state user-modify-playback-state` |
| `SPOTIFY_CATALOG_MARKET` | Yes | ISO 3166-1 alpha-2, for example `AR` |
| `TRUST_PROXY` | Yes | `1` (Express proxy trust; see section 5) |
| `CLIENT_IP_SOURCE` | Yes | `railway-x-forwarded-for` (anonymous client identity; see section 5) |
| `RATE_LIMIT_OVERRIDES` | No | Unset (code defaults) |
| `GENERATION_CONCURRENCY_PER_CLIENT` | No | Unset (default 2) |
| `GENERATION_CONCURRENCY_GLOBAL` | No | Unset (default 6) |
| `AI_REFINEMENTS_PER_SESSION` | No | Unset (default 10 refinement interpretations per Create with AI session) |
| `LASTFM_ENABLED` | No, `preserve()` | Unset (on). `false` is the Last.fm kill switch; see [Disabling Last.fm](#832-disabling-lastfm-and-deleting-its-data) |

### 8.3 API secrets (Railway)

| Variable | Required | Notes |
|---|---|---|
| `SPOTIFY_CLIENT_SECRET` | Yes | Never exposed to the web app |
| `JWT_SECRET` | Yes | ≥ 32 random characters (`openssl rand -base64 48`). Signs session JWTs and derives the transfer-token key; rotating it signs everyone out and invalidates transfer tokens |
| `LASTFM_API_KEY` | Unless `LASTFM_ENABLED=false` | Required for Discover and similar-artist features. The Last.fm account that owns the key must have an active Last.fm Pro subscription; see [Last.fm Pro](#831-lastfm-pro) |
| `SPOTIFY_TOKEN_ENCRYPTION_KEY` | Yes, `preserve()`, sealed | 32 random bytes in base64 (`openssl rand -base64 32`). Encrypts the stored Spotify tokens (section 23.2). Never reuse `JWT_SECRET` or another key |
| `SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY` | Only while rotating, `preserve()`, sealed | The retired key, decrypt-only. Remove it once section 23.2 step 5 passes |

### 8.3.1 Last.fm Pro

Last.fm is the discovery provider (similar artists, similar tracks, and tag
charts). Spotify remains the catalog and publishing provider. Since 1 December
2026, Last.fm answers non-scrobbling methods with HTTP 403 and error `33`
unless the account that owns `LASTFM_API_KEY` has an active Pro subscription.
Melofuse does not scrobble, so Discover, similar artists, and tag charts all
require that subscription. Activating Pro on the key's account is the
operational fix; the API does not fall over to another discovery provider.

Keeping that subscription renewing is an operational obligation. Under clause 2.2
of the [Last.fm API Terms](https://www.last.fm/api/tos), a lapse ends the right
to use the API immediately, and termination requires deleting the stored Last.fm
data.

A missing key is `LASTFM_NOT_CONFIGURED`. A Last.fm failure while loading
similar artists or tracks is `LASTFM_SIMILAR_FAILED` (HTTP 422). A thin but
successful answer is `DISCOVER_NOT_ENOUGH_SIMILAR`, not a provider failure.

Permanent access failures are not retried and are not cached as an empty
chart. The log event `lastfm_request_failed` carries only `provider`,
`operation`, `httpStatus`, `lastFmErrorCode`, `category`, `retryable`, and
`requestId`. It does not include the API key, the request URL, the provider
message, or artist and track names.

| What you see | Category | What to do |
|---|---|---|
| `lastFmErrorCode` 33 (`credentials_rejected`) | Permanent. Pro is missing or inactive on the key's account | Subscribe that account to Last.fm Pro, confirm `LASTFM_API_KEY` is the key from that account, redeploy `api` only if the variable changed, then retry Discover once |
| `lastFmErrorCode` 10 or 26 (`credentials_rejected`), or 4 (`authentication`) | Permanent. Invalid, suspended, or not permitted key | Replace the key with one from the Pro account. Do not retry in a loop |
| `category` `access_denied` (HTTP 401/403 without one of those codes) | Ambiguous: Last.fm, a proxy or a block refused the request | Check Last.fm status and the account before changing anything. It is not evidence that the key or the authorization was revoked |
| `category` `quota_unavailable` | Redis could not answer, so no request was sent | Restore Redis; nothing is wrong at Last.fm |
| `category` `rate_limited` (code 29 or HTTP 429) | Not retried | Wait and retry the user request later. Do not raise Last.fm concurrency |
| `category` `timeout`, `network`, or `provider_server` | One automatic retry, then the user can retry | Check Last.fm status. A later attempt is safe |
| `DISCOVER_NOT_ENOUGH_SIMILAR` and no `lastfm_request_failed` | Legitimate thin result | The seed has too few matches. Try another seed |

HTTP 200 with error `6` (and, for `track.getSimilar` only, HTTP 200 error `4`)
means that name was not found. Those are empty results, not access errors.

### 8.3.2 Disabling Last.fm and deleting its data

`LASTFM_ENABLED=false` makes the API refuse every Last.fm operation before it
reads the cache, writes the cache or opens a connection. Similar artists and
playlist generation answer `DISCOVERY_UNAVAILABLE` (503) without falling back to
Spotify; sign-in, search, Library, statistics and playback keep working, and
`LASTFM_API_KEY` is no longer required. It is an environment variable, not a
Redis flag: production Redis is not persisted and a restart must not re-enable
Last.fm.

| Signal | Action |
|---|---|
| Notice from Last.fm, or Pro shown as expired or cancelled on the account page | Loss of authorization: disable and purge |
| Repeated codes 10, 26 or 33 (`credentials_rejected`) | Check the account. The API fails generations with `DISCOVERY_UNAVAILABLE` and pauses by itself for 5 minutes at a time; do not purge yet |
| HTTP 401/403 without those codes (`access_denied`) | Same pause and failure. Ambiguous: never a loss of authorization on its own |
| Timeouts, 5xx, 429, error 29 | Never a loss of authorization |

Procedure (production steps are run by the owner):

1. Set `LASTFM_ENABLED=false` on `api` and wait until only the new deployment
   serves; an older instance could write to the cache again.
2. In the `api` service shell, inspect and then purge:

   ```bash
   npm run lastfm:purge -w @melofuse/api -- --scope=termination --dry-run
   npm run lastfm:purge -w @melofuse/api -- --scope=termination --confirm
   ```

   It removes the Last.fm cache, Spotify Mode previews and Create with AI
   sessions (tracks chosen from Last.fm data). It keeps publication results, the
   Library, statistics and every other key, and prints counts per namespace
   without key names. `--confirm` refuses to run while Last.fm is enabled. It
   exits non-zero if anything matching is left.
3. Run the dry run again, now and after 30 minutes: every count must be zero.
4. Remove `LASTFM_API_KEY` and delete the key at Last.fm (clause 9.3). Purge
   local stacks the same way and run `redis-cli BGREWRITEAOF` on them, because
   local Redis is persisted.
5. Record the date and counts, so a written confirmation can be sent within 14
   days if Last.fm asks.

Recovery: confirm the Pro subscription and key (and Last.fm's written consent if
they ended access), restore `LASTFM_API_KEY`, set `LASTFM_ENABLED=true`,
redeploy, and run one minimal smoke test with approval. The cache refills on
demand.

`--scope=images` removes only the three namespaces that once stored Last.fm
image URLs (`similar-v3`, `similar-tracks-v4`, `tag-artists`). It may run while
Last.fm is enabled; the cost is a cold refill of those namespaces.

Run it **only after every `api` instance runs the code that stores no images**.
An older instance that is still serving, including the one being replaced during
a deploy, would store them again. The owner runs it:

1. Confirm that the new deployment is active and the previous one was removed.
2. Run the dry run, then the purge:

   ```bash
   npm run lastfm:purge -w @melofuse/api -- --scope=images --dry-run
   npm run lastfm:purge -w @melofuse/api -- --scope=images --confirm
   ```

Entries counted by a later dry run are new, image-free ones. After a rollback to
older code, purge again once the newer code is back.

### 8.4 Data stores (Railway references)

| Variable | Required | Value |
|---|---|---|
| `DATABASE_URL` | Yes | IaC reference `postgres.env.DATABASE_URL` |
| `REDIS_URL` | Yes | IaC reference `redis.env.REDIS_URL` |

### 8.5 Feature gates

| Variable | Required | Production value |
|---|---|---|
| `GUEST_SPOTIFY_ACCESS_ENABLED` | Set explicitly (unset means `false`) | `false` |
| `SPOTIFY_ALLOWED_USER_IDS` | No (empty means nobody) | Comma-separated Spotify user IDs of the authorized accounts, set in Railway only |
| `GUEST_TRANSFER_ENABLED` | Set explicitly | `false` |

### 8.6 Startup validation

With `NODE_ENV=production` the API refuses to start
(`apps/api/src/config/production-environment.ts`) when:

- any variable marked required above is missing or blank;
- `LASTFM_API_KEY` is missing while Last.fm is enabled, or `LASTFM_ENABLED` is
  set to anything but `true` or `false` (checked in every environment);
- `FRONTEND_URL` is not an `https` origin without path or trailing slash;
- `SPOTIFY_REDIRECT_URI` is not `https`;
- `JWT_SECRET` is shorter than 32 characters or equals the example value;
- `SPOTIFY_TOKEN_ENCRYPTION_KEY` is missing, or it or
  `SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY` is not exactly 32 bytes in canonical
  base64 (the error never prints the value);
- `TRUST_PROXY` is `false`/`0` or invalid (`true` is always rejected);
- `CLIENT_IP_SOURCE` is not `express` or `railway-x-forwarded-for`;
- `GUEST_SPOTIFY_ACCESS_ENABLED` is set to anything but `true` or `false`;
- `AI_SERVICE_URL` is set but is not an `http(s)` URL without credentials, or
  `AI_SERVICE_TOKEN` is shorter than 32 characters (both are optional; see
  [AI service](#19-ai-service)).

The session lifetime is fixed at 7 days in code: the JWT `exp` and the cookie
`maxAge` share one constant (`SESSION_TTL_SECONDS`).

### 8.7 Local development

| Variable | Local value |
|---|---|
| `FRONTEND_URL` | `http://127.0.0.1:5173` |
| `VITE_API_URL` | `http://127.0.0.1:3000` |
| `SPOTIFY_REDIRECT_URI` | `http://127.0.0.1:3000/api/auth/spotify/callback` |
| `TRUST_PROXY` | `false` |
| `CLIENT_IP_SOURCE` | `express` (or unset) |

`127.0.0.1` is the canonical local origin: Spotify rejects `localhost`
redirect URIs, and CORS/origin checks compare origins exactly.

## 9. Browser security model

Session cookie `melofuse_session` (and the 10-minute `oauth_state` cookie):
`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, **host-only** (no `Domain`),
so it is scoped to `api.melofuse.app`.

- `melofuse.app` and `api.melofuse.app` are the same
  site (`melofuse.app`), so `fetch(..., { credentials: 'include' })`
  sends a `Lax` cookie and third-party-cookie blocking does not apply.
- The OAuth callback is a top-level `GET` navigation, so `Lax` sends
  `oauth_state`.
- CORS allows exactly `FRONTEND_URL` with credentials; never `*`.
- A saved cover is `GET /api/playlists/:id/cover`: `Content-Type: image/jpeg`,
  `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`. The
  page loads it as an image without `crossorigin`, so the host-only `Lax`
  cookie is sent from `melofuse.app` to `api.melofuse.app` (same
  site, cross-origin). The API does not set `Cross-Origin-Resource-Policy`,
  and the web CSP does not restrict `img-src`. A missing or unowned cover is
  `404`. Logging out drops the cookie, so the next image request is
  unauthenticated.
- `OriginCsrfGuard` rejects state-changing requests whose `Origin`/`Referer`
  is not exactly `FRONTEND_URL`. This matters because `SameSite=Lax` treats
  every `*.melofuse.app` subdomain as same-site.
- Swagger (`/api/docs`) is only mounted outside production.

## 10. Spotify Developer Dashboard

Melofuse uses its own Spotify application. Section 28.4 covers switching a
running deployment to another application.

App settings:

| Field | Value |
|---|---|
| Website | `https://melofuse.app` |
| Redirect URIs | `https://api.melofuse.app/api/auth/spotify/callback` and, for local development, `http://127.0.0.1:3000/api/auth/spotify/callback` |
| Privacy policy URL (if the dashboard/quota form asks) | `https://melofuse.app/privacy` |
| APIs used | Web API |
| User Management | Add every Spotify account that will sign in (Personal Tier allowlist) |

Redirect URIs must match exactly; `localhost` is not accepted. Catalog reads use
Client Credentials, so the dashboard allowlist does **not** restrict them; the
API's own access policy does (section 21). The production client secret lives
only in Railway; local development keeps it in the untracked `apps/api/.env`.

## 11. Logging and privacy

Structured JSON logs go to Railway's log view. They must never contain Spotify
access/refresh tokens, session JWTs or cookies, transfer tokens, Soundiiz
share URLs, full tracklists, or secrets.

- Every outbound call (Spotify accounts, profile and Web API, Last.fm, the AI
  service, Soundiiz) logs the method, a content-free URL, the status, the
  duration and the request id, in every environment. No request or response
  body is ever logged, because token, profile and playlist responses carry
  credentials and user content. The URL is content-free: ID-like path segments
  become `:id`, and every query value except operational keys (`method`,
  `type`, `limit`, `offset`, `market`, `format`, `autocorrect`, `fields`,
  `additional_types`, `include_groups`, `page`) becomes `***`, so search terms
  and artist/track/genre names are not logged.
- Token refresh, rejected authorizations and maintenance log fixed event names
  only (`spotify.token.refresh_failed`, `spotify.authorization.rejected`,
  `spotify.credentials.unreadable`,
  `spotify.credentials.reencrypted`, `spotify.authorization.checked`,
  `spotify.maintenance.failed`), with counts and categories but never a user id,
  Spotify id, token or provider error text.
- Playback failures return fixed messages, never Spotify's error text, and
  cache warnings name the key namespace, not the key (keys embed user ids).
- The OAuth callback logs a failure by class name and stack frames, never the
  `code`, `state` or the provider's message.
- Soundiiz calls log no bodies; `transfer.created`/`transfer.failed` log
  counts, categories and durations only.
- Generation diagnostics (Spotify catalog, genre and Discover fallbacks) log
  counts, never the artist, track or tag names involved. Last.fm failures log
  `provider`, `operation`, `httpStatus`, `lastFmErrorCode`, `category`, and
  `retryable` (`lastfm_request_failed`). They do not log the provider message,
  the request URL, or the API key.
- Each playlist generation logs one `generation.metrics` line: `kind`,
  `outcome`, `errorCode` on failure, `durationMs`, `requestId` and, for Spotify
  and Last.fm, counts of requests, retries, cache hits, cache misses and errors
  by status or category. It carries no queries, names, ids, prompts or
  credentials. Spotify requests rejected locally during a `Retry-After` window
  count as `local_cooldown` errors and not as requests.
  It also shows which Spotify requests contributed directly to the playlist:
  - `tracksDelivered`: tracks in the generated playlist, `0` for a generation
    that did not succeed.
  - `spotify.operations`, by catalog operation: `requests`, `cacheHits`,
    `cacheMisses`, and `contributed`, the calls whose answer supplied at least
    one delivered track or credited artist.
  - `resolutions.artist` and `resolutions.track`: the outcome of each artist
    identity search and track resolution that was sent. Artist outcomes:
    `resolved`, `no_results`, `homonyms`, `alias_only`, `script_mismatch`,
    `name_mismatch`. Track outcomes: `resolved`, `no_results`,
    `artist_mismatch`, `artist_script_mismatch`, `artist_id_mismatch`,
    `homonyms`, `title_mismatch`, `unreadable_results`, `provider_error`.
  - `fallbacks`, by name (`artist_search_page`, `genre_seed_artists`,
    `similar_artists`, `seed_artist_top_tracks`): `spotifyRequests`,
    `contributed` and `lastfmRequests`.

  Operation, fallback and outcome keys come from closed lists, so the line has
  bounded cardinality. Track and artist ids are held in memory during the
  generation to attribute contributions and are never written.

  `requests - contributed` is spend **without a direct contribution**, not
  unnecessary spend. A search that finds a name ambiguous or a title missing is
  what enforces identity and matching, and the lookup of a Discover seed
  validates the input. Removing any of them needs its own analysis.

  Attribution limits:
  - Read contribution only where `outcome` is `success`.
  - `requests` counts attempts and `contributed` counts calls, so a retried
    call shows a difference even if it contributed.
  - A track or artist served from cache is credited to no call, and cached
    answers are not resolution outcomes.
  - An artist search is credited when a delivered track credits that artist,
    even if the track came from another source.
  - The line does not say why a resolved track was left out (duplicate, filter,
    over-fetch) or split Last.fm requests by operation.

  Shares obtained with simulated providers depend on the rates chosen for the
  simulation. How often each cause happens is known only from this line in real
  traffic.
- Query parameters named like tokens, secrets, `code`, or `api_key` are
  redacted.
- The limiter logs a 12-character HMAC-SHA-256 of the caller identity keyed
  with a random per-process key (an unkeyed hash of an IPv4 address could be
  reversed), never raw IPs or user IDs. The key rotates on every restart, so
  the hash correlates events within one process only.
- Every API request gets an opaque `X-Request-Id` (random UUID, response
  header). Create with AI events carry it as `requestId`, and the API forwards
  it to the AI service, which logs it on its model-call events. It is not an
  auth credential and contains no user data.
- Unhandled errors log the error class name, `requestId` and stack frames, not
  the error message (messages can embed request or ORM content).
- Create with AI logs metadata only (`ai.operation`, `ai.diagnostic`,
  `ai.service_call` in the API; `ai.model_request`, `ai.model_call` in the AI
  service). See `docs/engineering/ai-data-handling.md` for the allowlist.
- Log retention is configured in Railway and Cloudflare, outside this
  repository; the application does not set or enforce a retention period.
- The Create with AI ownership credential never appears in a URL. The
  `/api/ai/sessions/:sessionId` path carries a public identifier derived
  one-way from that credential; the credential itself travels in the
  `X-Ai-Session-Key` request header. Edge access logs record request paths and
  not request headers by default, so do not enable request-header capture (for
  example Cloudflare Logpush request-header fields) for that header.
- The rate-limit `identityHash` in `request_limit.rejected` is a log label only:
  an HMAC keyed with a random per-process secret, so it changes on restart and
  differs between replicas. Limits are enforced on the stable identity key
  (`u:<userId>` or `ip:<address>`) in the shared store, never on that hash.
- Known residual exposure: the edge HTTP logs of the hosting provider record
  request paths, including the one-time OAuth `code`/`state` on the callback.

## 12. Deploy procedure

1. Merge to `main` with green CI.
2. If `.railway/railway.ts` changed: `railway config plan`, review it
   against the known drift in section 4.3, then `railway config apply` only
   if nothing applied outside IaC would be removed.
3. Two deploys follow a successful "CI" push to `main`, independently and in
   no required order relative to each other:
   - Deploy Railway (section 4.10) deploys `api` and `ai` when the tree diff
     from the active deployment touches that service's watch patterns. The
     API build runs the pre-deploy migration and switches traffic after
     `/api/health` returns 200. A service whose paths did not change is not
     deployed.
   - GitHub Actions' `deploy-web.yml` (section 3.1) waits for the "CI"
     workflow run on `main` to conclude, and deploys the SPA with Wrangler
     only if it succeeded.
   Neither waits on the other: the frontend and the API are independent
   deployables, and GitHub Actions never waits on a Railway deployment
   (Railway's own status is not surfaced as a GitHub check, so doing so would
   risk an ordering cycle).
4. Run the smoke tests (section 13).

First deploy order: IaC apply (section 4.4) → secrets (dashboard), Redis
settings and PostgreSQL volume size (section 4.2) → first API deploy → API custom
domain → Worker deploy with `VITE_API_URL` → Spotify dashboard → smoke
tests → remove the generated Railway domain.

## 13. Post-deploy smoke tests

These checks verify the deployment and environment-specific integration
(hosting, networking, OAuth callback, production configuration). They are not
a substitute for local functional validation: functional fixes are reproduced
and validated locally first (see `docs/engineering/code-conventions.md` →
Testing).

### Signed out, anonymous access disabled (production default)

Run the checks of section 21.4.

### Guest (only when `GUEST_SPOTIFY_ACCESS_ENABLED=true`)

- [ ] `https://melofuse.app` loads; a hard reload on `/create`,
      `/create/discover` and `/privacy` returns the page (route document, no 404), and an unknown path returns 404.
- [ ] `/create`: the App Home offers Mix, Discover and Create with AI, and does
      not redirect to Mix.
- [ ] `/create/mix`: artist search shows results with a Spotify link per result;
      selected chips link to Spotify.
- [ ] `/create/discover`: artist and track seeds work; genre list loads.
- [ ] Generate a Mix and a Discover playlist: NDJSON progress reaches the
      result; tracks link to Spotify; cover artwork (when shown) links to
      Spotify.
- [ ] Only with `GUEST_TRANSFER_ENABLED=true`: the Soundiiz card offers `Prepare transfer`; it calls
      `POST /api/transfers` and then shows an explicit `Continue on Soundiiz`
      link. Nothing redirects or opens a window on its own.
- [ ] `/library` redirects to `/create` with the Spotify-required notice.
- [ ] Footer "Terms" opens `/terms` and "Privacy" opens `/privacy`; the contact link is
      `mailto:privacy@melofuse.app`.

### Spotify Mode (allowlisted account)

- [ ] Connect Spotify from the landing page → consent → callback lands on
      `/create`; started from `/create/mix` it comes back to `/create/mix`.
- [ ] Preview a Mix and a Discover playlist (nothing is written to Spotify),
      then Save to Spotify with "Add a cover image" on; they appear in Spotify with the Melofuse graphic cover (no Spotify artist or
      album artwork in it).
- [ ] Library and Stats load.
- [ ] Log out → `/create` shows the access notice (or the Guest App Home when
      anonymous access is enabled).

### Security and operations

- [ ] HTTPS on both hosts; `http://melofuse.app` redirects to
      `https://` with a `301` through the scoped Redirect Rule of section 3.3.
- [ ] Response headers on the web host match section 3
      (`curl -sI https://melofuse.app/create/mix`).
- [ ] DevTools → Application → Cookies (`api.melofuse…`): `melofuse_session`
      is `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, no `Domain`,
      expires in 7 days.
- [ ] CORS rejects foreign origins:
      `curl -si -H 'Origin: https://evil.example' https://api.melofuse.app/api/health`
      returns `Access-Control-Allow-Origin: https://melofuse.app`
      (never the foreign origin or `*`), so the browser blocks the read; the
      preflight from the web host returns the same origin and
      `Access-Control-Allow-Credentials: true`.
- [ ] CSRF: `curl -si -X POST -H 'Content-Type: application/json' -d '{}' https://api.melofuse.app/api/generate/mix`
      → `403`; the same with `-H 'Origin: https://evil.example'` → `403`.
- [ ] `https://api.melofuse.app/api/docs` → `404`.
- [ ] `GET /api/health` → `200`, `database: up`.
- [ ] `npx prisma migrate status` against production → up to date.
- [ ] Redis over Railway SSH (section 6): 256 MiB `maxmemory`,
      `noeviction`, RDB/AOF disabled, 512 MiB container limit.
- [ ] Spotify previews: see
      [section 20.6](#206-verification).
- [ ] Optional, in a quiet window: stop Redis → generation returns
      `503 SERVICE_UNAVAILABLE`, search keeps answering; start Redis → both
      recover without an API restart.

### Client IP identity (required — M10 is not complete without it)

Use a cached query so the test does not spend Spotify quota (run it once
first to warm the cache). `search` allows 60 requests per 60 s per identity.

```sh
API=https://api.melofuse.app
for i in $(seq 1 61); do
  curl -s -o /dev/null -w '%{http_code}\n' "$API/api/artists/search?q=daft%20punk"
done | sort | uniq -c              # expect 60 × 200 and 1 × 429

curl -s -o /dev/null -w '%{http_code}\n' \
  -H 'X-Forwarded-For: 203.0.113.9' "$API/api/artists/search?q=daft%20punk"
                                    # expect 429: a spoofed header does not change identity
```

- [ ] Within the same minute, from a genuinely different network (for example
      a phone on mobile data), the same request returns `200`.
- [ ] The `request_limit.rejected` log lines of one run of the loop carry the
      same `identityHash`. The hash is an HMAC keyed with a random
      per-process secret (section 11), so it cannot be recomputed from your
      IP address and changes after every restart; the identity itself is
      proven by the 429 behavior above.

Run the loop with separate connections (one `curl` per request) and once
more reusing one connection; both must stop at 60.

If all anonymous callers share one identity, new connections get a fresh
bucket, or the spoofed header changes the identity, stop: correct
`CLIENT_IP_SOURCE` from the observed chain and repeat.

## 14. Rate limits and capacity

Production starts with the M5 defaults and one API replica:

| Bucket | Default | Store unavailable |
|---|---|---|
| `search` | 60 / 60 s | fail-open |
| `similar` | 60 / 60 s | fail-open |
| `resolve` | 20 / 60 s | fail-closed |
| `generation` | 12 / 600 s | fail-closed |
| `transfer` | 10 / 600 s | fail-closed |
| `publish` | 12 / 600 s per user | fail-closed |
| Generation concurrency | 2 per client, 6 global | fail-closed |

`publish` is shared by Create with AI publish and Spotify preview save (see
[section 20.4](#204-publish-quota)).

Observe before changing anything (`RATE_LIMIT_OVERRIDES`,
`GENERATION_CONCURRENCY_*`):

- `request_limit.rejected` volume per bucket and reason;
- Spotify `429` / quota errors and cooldowns (Personal Tier budget is the
  real ceiling);
- `CAPACITY_EXCEEDED` (global cap) versus `CONCURRENCY_LIMITED` (per client);
- generation duration versus the 30 s lease/10 s renewal
  (`request_limit.permit_lost`);
- Redis `used_memory` and `store_unavailable` warnings.

Deferred: IPv6 /64 grouping, contextual Guest market.

### 14.1 Last.fm request budget

The Last.fm API Terms of Service (4.4) allow an average of 2 requests per second
over any rolling five minutes and 50,000 per calendar month, added up across
every key and application of the account. The API keeps its own lower ceilings,
checked before every HTTP attempt, retries included:

| Limit | Value | When reached |
|---|---|---|
| Rolling 5 minutes | 540 requests | Refused (`DISCOVERY_RATE_LIMITED`, 429) |
| Calendar month (UTC) | 45,000 requests | Refused until the next month |
| Burst | 5 requests per second | Takes the next slot in arrival order; refused at once if it is over 10 s away |
| HTTP 429 or Last.fm error 29 | `Retry-After`, else 60 s doubling to 15 min | Refused for that time |
| Credentials rejected by Last.fm (codes 10, 26, 33) | 5 min | Refused (`DISCOVERY_UNAVAILABLE`, 503); `lastfm_credentials_rejected` |
| HTTP 401/403 without those codes | 5 min | Refused (`DISCOVERY_UNAVAILABLE`, 503); `lastfm_access_denied` |
| 5 consecutive timeouts, network or 5xx failures | 30 s | Refused |

Cached answers, read from Redis, are still served in every case. A rate limit, an access refusal or an
unavailable budget ends the generation: no partial result and no Spotify search
in its place. Timeouts, network and 5xx failures keep the existing graceful
fallbacks.

State lives in Redis under `melofuse:lastfm-usage:*` and is shared by every
instance. While Redis is unavailable **no request is sent** and generations that
need Last.fm fail with `DISCOVERY_UNAVAILABLE`: a shared ceiling that cannot be
enforced is not approximated per process. Production Redis is not persisted, so
a restart resets the month counter: the hourly `lastfm.usage` log line is the
record.

A request holds its slot while it waits, so one refused after waiting still
counts. The 10 s limit is per request. A generation running alone is slowed to 5
requests per second and concurrent ones share that rate; since no window admits
more than 540, the throttling adds at most about 108 s per window. The server
has no generation deadline, and a generation whose browser gave up keeps running
(and keeps its concurrency slot) until it ends.

- `lastfm.usage` (hourly): window and month totals (`null` while Redis is
  unavailable), burst waits, local, coordination and provider rejections,
  transient failures and the last `Cache-Control` seen.
- `lastfm.month_budget`: the month crossed 50 % or 80 % of the ceiling.
- `lastfm_credentials_rejected` (error): check the Pro subscription and the key
  on the Last.fm account page.
- `lastfm_access_denied` (error): the refusal does not say why; check before
  acting on the key.

Neither is by itself a loss of authorization, and nothing is purged or removed
automatically.

**Operational limitation:** the quota is controlled only across consumers that
use the same Redis. Anything else that uses the same Last.fm account (local
development and local benchmark runs included) counts against the provider's
limits and is not visible to these counters. Do not connect a development
environment to the production Redis to close this gap.

### 14.2 Last.fm cache size

Clause 4.3.4b allows at most 50 MB of Last.fm data at any time. The API keeps
its cache under **40,000,000 bytes**. Entry lifetimes are unchanged: 7 days, and
30 minutes for empty or partial answers.

- **What is measured:** for each entry, the UTF-8 bytes of its value plus three
  times those of its key (the entry and its two references in the index). Redis
  structure overhead is not included.
- **How it is enforced:** every write is one Lua script that releases expired
  entries, evicts the soonest-expiring ones until the new entry fits, stores it
  and updates the total. Redis runs scripts one at a time, so concurrent writers
  and several instances cannot exceed the bound. The index lives under
  `melofuse:lastfm-cache-index:*`.
- **Without Redis:** nothing is cached and no process keeps a copy of its own,
  because separate copies could not be held to one limit. No request is sent
  either (section 14.1).
- **Reported:** `cacheBytes`, `cacheEntries`, `cacheEvictions` and
  `cacheOversizedWrites` in the hourly `lastfm.usage` line. `cacheBytes` can
  include expired entries until a later write releases them.
- **Entries written before this bound existed** are not in the index. They expire
  within 7 days; until then the total reads low by their size.

## 15. Rollback

| What | How |
|---|---|
| Frontend | Cloudflare → Workers → `melofuse-web` → Deployments → roll back, or `npm exec --no -- wrangler rollback --config apps/web/wrangler.jsonc`. `VITE_API_URL` is baked into each build. A rollback to a web without `/create` (before #67) first requires an API whose `POST_LOGIN_PATH` is `/app` (section 3). |
| API | Railway → API service → Deployments → redeploy/rollback the previous successful deployment. Migrations are not reverted. Never target a deployment that predates the access policy (section 21.5). Around the Spotify content minimization and the legacy column removal, see sections 22.4 and 22.5. Never target a deployment that predates token encryption once any account has been re-encrypted (section 23.6). |
| Deploy Railway | Set `MELOFUSE_RAILWAY_DEPLOY_ENABLED` to a value other than `true` and let an in-flight job finish (section 4.10). Re-enable autodeploy for `api` and `ai`, then confirm `deploymentTriggers` exist again with `checkSuites: true`. Disabling autodeploy removes those triggers, so Wait for CI returns only if that re-enable recreates them. Do not cancel the running job. Do not `railway config apply`. |
| AI service | Railway → `ai` → Deployments → redeploy/rollback the previous successful deployment. Stateless; nothing to migrate. |
| Database | No down migrations. Keep migrations expand-only so the previous API version still works; the one exception is the legacy column removal (section 22.5). Restore the pre-migration dump only for a destructive failure (section 7). |
| Feature gates / limits | Change `GUEST_TRANSFER_ENABLED` or `RATE_LIMIT_OVERRIDES` in Railway; a variable change redeploys. Emergency brake for external transfer: `GUEST_TRANSFER_ENABLED=false`. Emergency brake for generation: `RATE_LIMIT_OVERRIDES=generation=1/3600`. |
| Create with AI | See [section 19.6](#196-feature-gate-and-kill-switches). Config-only; no database rollback. |
| Spotify previews | See [section 20.7](#207-rollback). Roll back the API; previews are Redis-only and expire. |

## 16. Guest transfer gate

`GUEST_TRANSFER_ENABLED=false` is the production value. The adapter, contracts,
UI and tests stay in the codebase. `POST /api/transfers` is also behind the
access policy (section 21), so a signed-out caller gets `401` before the gate
is evaluated.

The variable switches the external integration:

| Value | Effect |
|---|---|
| `true` | Guest results carry a `transfer` token; `POST /api/transfers` creates a Soundiiz import link |
| `false` | Guest results carry `transfer: null`, the Soundiiz card disappears and `POST /api/transfers` returns `404`. Generation, search and Spotify Mode are unaffected by this gate |

A variable change redeploys the API.

Operational notes:

- Soundiiz is an external dependency. Its public playlist-import endpoint is
  called once per transfer, with a 10 s timeout and no retries; failures map to
  `TRANSFER_PROVIDER_UNAVAILABLE` or `TRANSFER_PLAYLIST_REJECTED`.
- Melofuse sends only the playlist title, its description when present, and per
  track the title, the artists and the ISRC when known. It sends no destination:
  the destination service is chosen by the user on Soundiiz.
- Transfer tokens are HS256-signed JWTs with issuer `melofuse` and audience
  `melofuse:playlist-transfer`, carrying only the playlist/track data above (no
  user, session, or Spotify identifier), reusable until they expire.
- The Soundiiz import URL returned to the client is validated (`isSafeShareUrl`)
  before it is shown: foreign hosts, subdomains, ports, credentials, query
  strings and fragments are all rejected. An unsafe response is mapped to
  `503 TRANSFER_PROVIDER_UNAVAILABLE` and never forwarded to the browser.
- Melofuse does not send or control the destination playlist's visibility. In
  the validated Spotify-destination transfer, the playlist Soundiiz created
  was public; Melofuse cannot currently override that.
- The `OriginCsrfGuard` runs before the feature gate: a request from the
  production `Origin` from an allowed caller when the gate is off resolves to `404`,
  but a missing or foreign `Origin` is rejected with `403` regardless of the
  gate's state.
- Transfer tokens, Soundiiz request and response bodies and the temporary share
  URL must never be logged (section 11). If any of them appears in the logs,
  set `GUEST_TRANSFER_ENABLED=false` until it is fixed.

## 17. Provider attribution

Surfaces that show Spotify metadata or artwork credit Spotify once per content
block and link back to the Spotify object. Links use the validated URL returned
by Spotify (`external_urls.spotify`) when there is one; otherwise the web app
builds the canonical `https://open.spotify.com/{artist|track|playlist}/{id}` URL
from the stable Spotify identifier it already holds, without any extra request.
Only `https://open.spotify.com/…` destinations are rendered; anything else, and
identifiers that are not alphanumeric, produce no link. Last.fm and MusicBrainz
content is never linked as Spotify content.

Credits are rendered by the shared `ProviderCredits` component
(`apps/web/src/components/brand/provider-credits.tsx`): the Spotify full logo
and, where Last.fm data shaped the content, a textual Last.fm credit followed by
a link to the Last.fm API terms. It draws no container, background or separator.
Do not repeat the logo inside a block.

The link-back is the item's name, in the existing type style. A separate neutral
external-link icon is used only where the row already has another primary
interaction (selecting a search option, playing a track). An item does not get
two links to the same destination.

| Surface | Link-back | Attribution |
|---|---|---|
| Artist and track search | External-link icon beside each option (never nested in it) | Logo in a fixed footer of the results popup, outside the scrolling list |
| Selected artists in Mix | Chip name | Logo once, below the chips |
| Selected seed in Discover | Artist or track name | Logo once, below the seed card |
| Similar-artist suggestions | External-link icon beside each suggestion (never nested in the add button), to the artist's Last.fm page | Last.fm credit linking to the seed artist, and the API terms link |
| Guest, AI and Spotify Mode previews | Track title; external-link icon on rows with playback controls | One `ProviderCredits` with the logo and the Last.fm credit |
| AI refinement diff | Removed track titles; added and moved tracks are linked in the proposed playlist below | None of its own; covered by the result's credit |
| Library | Open in Spotify for the stored playlist; names in the expanded recipe | Logo once per expanded artist or track recipe. A saved cover is the image Melofuse keeps and is loaded from the API |
| Stats | Artist name | Logo once, in the block footer |

Metadata is shown as Spotify provides it: titles are never rewritten, every
credited artist is listed in Spotify's order (`artists`), and truncated text is
available in full through its tooltip. `artistId` and `artistName` on the wire
identify the artist a track was matched for and drive generation and refinement;
they are not display metadata. Explicit tracks (`explicit: true`) show a compact
"E" mark with a localized label; a missing classification is shown as nothing
and is never treated as clean.

Spotify album artwork is shown whole (`object-contain`, square), without
overlap, and nothing is drawn over it. Artist photos keep the circular mask used
across the product. Melofuse-generated playlist covers (title, palette and an
outlined Melofuse mark) are never composed from Spotify artwork and do not reuse
Spotify's green. The official Spotify embed renders its own chrome, which
Melofuse does not modify.

Brand assets are the unmodified official files from Spotify's Design &
Branding Guidelines, kept in `apps/web/src/assets/spotify/` (see its
`SOURCE.md`) and served as separate files (never inlined or re-encoded).
On Melofuse's charcoal surfaces only the **white monochrome** variants are
used:

| Place | Asset | Size |
|---|---|---|
| `ProviderCredits` | Full logo, white | 72 px wide (minimum 70 px), with at least half the icon height clear on every side |
| Connect Spotify buttons | Icon, white | 21 px, 11 px gap (half icon height) |

External-link icons are Lucide's `ExternalLink`, not a Spotify mark. In search
results they sit next to (not inside) the `role="option"` element, are reachable
with Tab while the list is open, and activating them never selects the option.

The Last.fm API Terms of Service require a "powered by AudioScrobbler and
Last.fm" logo button, catalogue links and a reference to the licence. Melofuse
shows the links and the licence reference; the credit is worded like the button
but is plain text, because using a Last.fm mark needs prior written approval.
**The logo requirement is therefore not met**, and no Last.fm logo or mark may be
added until that approval exists. A suggestion links to the URL Last.fm returned
only when it starts with `https://www.last.fm/`; otherwise the web app builds the
artist page URL from the name. Melofuse does not receive, store or serve Last.fm
images.

<a id="18-data-deletion-requests"></a>

## 18. Account deletion

Deletion is self-service. A user signed in with Spotify opens the account menu,
chooses **Disconnect Spotify**, confirms the destructive dialog, and the API
handles the rest:

`DELETE /api/account` (authenticated, Origin-checked) deletes the `users` row
for the session owner in a single statement. The foreign-key cascades remove
playlists, seed usage and usage stats in the same transaction, then the API
purges the cache entries registered for that owner (section 23.5), the
`melofuse_session` cookie is cleared, and the browser returns to Guest mode. The
call is idempotent: repeating it for an account that is already gone succeeds. No
developer action is required. The published contact address is for privacy
questions and for the requests that cannot go through the app (see below).

Deleting never touches the user's Spotify account. It does not remove a
publication from the Spotify library, and Melofuse stays in the user's list of
authorized apps until they remove it at `https://www.spotify.com/account/apps/`.

Operational notes:

- The API logs `{"event":"account.deleted"}` and nothing else about the
  account; there is no identifier to correlate afterwards, by design.
- Deletion is irreversible and there is no soft delete. A user who signs in
  again gets a new, empty account with a new internal id.
- Deleted data still exists in any earlier manual `pg_dump` (section 7) until it
  is disposed of, within 5 days (section 23.7).
- A database trigger records the internal id of every deleted account in
  `account_deletions` for 7 days, in the same transaction as the deletion, so a
  restore can remove accounts deleted after its backup (section 26). The
  application does not write or read that table apart from the hourly purge.
- A restore follows section 26.4 only; it never runs by hand with `pg_restore`.

Account model (`apps/api/prisma/schema.prisma`):

| Table | Identifies / holds | Relation to `users` |
|---|---|---|
| `users` | The account: `id` (internal), `spotifyId` (unique), `displayName`, `imageUrl` (both erased after a rejected authorization, section 23.1), encrypted Spotify `accessToken` / `refreshToken`, `tokenExpiresAt`, the lifecycle fields of section 23.1 and the Terms acceptance record of section 24 (`termsVersion`, `termsAcceptedAt`). `email` is a legacy column: it is never written and migration `20261211000000` nulled it | — |
| `playlists` | Library playlists: name, description, Spotify ID/URL, song count, duration, seeds and recipe (IDs and names only) | `userId` → `users.id`, `ON DELETE CASCADE` |
| `seed_usages` | Stats: artist/genre seeds used (ID and name), counts | `userId` → `users.id`, `ON DELETE CASCADE` |
| `user_usage_stats` | Stats counters | `userId` → `users.id`, `ON DELETE CASCADE` |

Guest usage stores nothing in PostgreSQL. Library songs and covers are not
persisted: they are read from Spotify on demand and cached per user in Redis
(songs 5 minutes, covers 30 minutes). Otherwise Redis holds catalog cache,
previews and AI sessions with their own expiry, and short-lived
rate-limit/concurrency keys (at most about 10 minutes); logs hold only hashed
identities.

### Requests from outside the app

Production runs are the owner's. Deletion deletes the whole account, creations
included, and cannot be undone.

**What triggers it.**

| Case | What to do |
|---|---|
| A request to delete the account or all data | This procedure |
| A verified request to unlink or disconnect Spotify, including when the person wants to keep their creations | This procedure |
| A confirmed revocation: a verified statement that they removed Melofuse at Spotify, or an explicit notice from Spotify about that account | This procedure |
| A rejected refresh (`invalid_grant`), a `rejected:` authorization in a dry run, or any other failure the app observes on its own | **Never this procedure.** It is not a revocation: the app erases tokens, name and image, keeps the account and asks to reconnect (section 23.1) |

Deleting the whole account on a disconnection or revocation is a product decision
taken because of how Melofuse is built today: without the Spotify sign-in nothing
can reach the account, and Melofuse has no selective erasure. It is not something
Spotify specifically requires; Spotify requires deleting the person's Spotify
personal data.

**Deadline.** 5 days (Developer Terms V.8, Appendix A §5.3). Write down in the
private operations notes the date the request arrived, or the revocation was
confirmed, and start verifying the same day.

**1. Offer Delete account.** Ask the person to sign in and choose Disconnect
Spotify and delete account in the account menu. Signing in is the verification
and nothing else is needed. This works for an account whose authorization was
rejected: signing in again reconnects it. Do not suggest this to someone who has
just removed Melofuse at Spotify only to delete it: that would ask them to grant
access again.

**2. Verify, only if they cannot or will not sign in.** The person has to control
a contact that was already associated with them before the request, for example
the email address used to add them to the Spotify allowlist, and you have to be
able to tie that contact to the account. A sender address can be forged: write to
the address on record and wait for the answer from it. None of these is proof,
alone or together: the Spotify ID or profile link, the display name, allowlist
membership, a browser cookie. If in doubt, delete nothing and ask again, noting
that the deadline is running. There is no other authentication or recovery
mechanism, and none is added for a request.

**3. Say what will be lost, when you can reach them.** Send this before deleting:

> Melofuse will delete your whole account on <date>, including your saved
> creations, their covers, your library and your stats. They cannot be recovered.
> Playlists already in your Spotify account are not deleted or changed. You can
> start again by signing in with Spotify, which creates a new, empty account,
> although you may need to ask us for access again first.

A missing answer does not suspend the deletion. A person who only asked to
unlink, has not removed Melofuse at Spotify and withdraws the request after
reading this has nothing pending: record it and stop.

**4. Dry run.** In the `api` service shell (section 4.6), where the database,
Redis and encryption key variables are already set:

```bash
npm run account:delete -w @melofuse/api -- --spotify-id=<Spotify user ID>
```

The identifier only locates the account; it verified nothing in step 2.
`--account-id=<internal users.id>` works too. A rejected account has no name or
image, so it cannot be found by them. The command matches one identifier exactly
and writes nothing:

```json
{"mode":"dry-run","found":true,"accountId":"<id>","authorization":"authorized:2026-12-10T10:00:00.000Z","disconnected":false,"creations":3,"deleted":false}
```

`found: false` means nothing will be deleted: check the identifier. `creations`
is how many saved creations will be lost. Note `accountId` and `authorization`
in the private operations notes until the case is closed.

`authorization` says which grant the account holds:

| Value | Meaning |
|---|---|
| `authorized:<date>` | The person last authorized Melofuse then |
| `rejected:<date>` | Spotify rejected the authorization then and no new one followed |
| `none` | No authorization is stored, for example after a restore |

If the person authorized **after** they disconnected or revoked, stop: they have
connected again. Do not delete for the revocation or the unlink request; ask them
and escalate to the owner before day 5. An explicit request to delete the account
still stands.

**5. Delete**, by the account id and with the `authorization` value just printed:

```bash
npm run account:delete -w @melofuse/api -- --account-id=<accountId> --confirm --authorization=<value>
```

The deletion and the check are one statement: if the person authorizes again, or
the authorization changes in any way after the dry run, nothing is deleted and
the command says so. Run the dry run again and reassess. It otherwise runs the
same deletion as the app (`DeleteAccountUseCase`): cascade, deletion marker
(section 26) and cache purge. Sessions of that account stop working at once.
Expect `"deleted":true,"cachePurged":true`.

Requests still running for the account cannot write it back: the database rejects
rows without an owner, and the purge marks the owner in Redis so that previews,
save results and AI sessions written afterwards are dropped. A Redis restart
loses that mark, so the API also reads the deletion ledger (section 26) after each
of those writes and discards it for a deleted account; if the ledger cannot be
read, the write is discarded and the request fails.

Residual risks: short-lived rate-limit and concurrency keys (about 10 minutes at
most) hold only counters and are not part of the purge; and if the API process
dies between such a write and its ledger check after Redis lost the mark, that
entry stays until it expires (at most about 24 hours).

The command calls neither Spotify nor any other provider: published playlists
are not deleted or changed.

**6. Complete a partial deletion.** Do not wait for cache expiry. Run the same
confirm command again until it reports `"cachePurged":true`; repeating it is
safe.

| Output | Meaning and action |
|---|---|
| `"deleted":true,"cachePurged":false`, exit code 1 | The account is deleted, the purge failed. Once Redis is healthy, run the same command again |
| `"found":false,"cachePurged":true` | The account was already gone and its cache entries are purged now. Check that the account id is the one from the dry run |
| `Redis is unreachable` or `... are required` | Nothing was deleted. Fix it and run again |
| `... changed since the dry run` | Nothing was deleted. Run the dry run again |
| `Account deletion failed (...)` | The outcome is unknown. Run the same command again |

If Redis was unreachable while the app was running, restarting the `api` service
also clears anything it held in process memory. If an in-app deletion was made
while the cache was failing, its account id is in `account_deletions` for 7 days
and the confirm command purges it (`--authorization=none`).

**7. Close the case.** Each of these is a separate step that the command does not
do:

- **Backups.** Delete every manual dump taken before the deletion (section 23.7),
  no later than day 5 of the case, even if it is less than 5 days old.
- **Allowlist.** Remove the person from `SPOTIFY_ALLOWED_USER_IDS`: it holds
  their Spotify user ID. They then need a new invitation to use Spotify features
  again.
- **Dashboard.** Remove the person under User Management in the Spotify app.
- **Reply.** Confirm the deletion and say that: playlists already in Spotify stay
  there; Melofuse cannot remove itself from the authorized apps
  (`https://www.spotify.com/account/apps/`); database backups can hold the data
  for up to 5 more days; signing in again, if invited, starts an empty account.

Never paste connection strings, tokens or real user identifiers into issues,
commits or chat logs.

#### Open risk: revocations Melofuse cannot see

Spotify does not say why an authorization stopped working, so a revocation that
nobody reports looks like an expiry. Melofuse erases the tokens, name and image
(section 23.1) and keeps `spotifyId`, publication ids and links, seed ids and
names, the Library and Stats. This is **not resolved**: do not record these
accounts as compliant.

## 19. AI service

`apps/ai` (FastAPI, Python managed by `uv`) interprets user-authored requests
for Create with AI. It runs in production as the private Railway service `ai`,
declared in `.railway/railway.ts` (section 4.1). The web entry point is gated
by a build-time flag (section 19.6).

### 19.1 Topology

```
browser ──► Cloudflare (SPA) ── no AI URL, no AI credential
browser ──► api (NestJS, public) ──► ai (FastAPI, private) ──► model provider (OpenAI)
                  └──► PostgreSQL, Redis, Spotify, Last.fm, Soundiiz
```

- The browser never calls `ai`; `ai` has no public domain, no TCP proxy and
  no CORS policy. `api` reaches it at `http://ai.railway.internal:8000`.
- `api` stays the only public backend. It owns sessions, rate limits,
  ownership checks and the provider-content firewall; AI sessions live in
  Redis (30-minute TTL, no PostgreSQL history). `ai` is stateless: restarts
  or replacement lose nothing but the requests in flight.
- `AI_PROVIDER_API_KEY` (the model-provider credential; an OpenAI key today) exists only on `ai`. `AI_SERVICE_TOKEN` exists only on
  `api` and `ai`.
- Mix, Discover, Library, publishing and transfer never call `ai`.

### 19.2 Service shape (Railpack)

| Setting | Value |
|---|---|
| Service | `ai`, same Railway project and environment, **no public domain**, no TCP proxy |
| Source | `github("camilasabino/melofuse", { branch: "main", rootDirectory: "apps/ai" })` in `.railway/railway.ts`, with no `checkSuites` (section 4.9). The runtime needs nothing outside `apps/ai` |
| Builder | `RAILPACK`: detects `pyproject.toml` + `uv.lock`, Python from `apps/ai/.python-version` (3.13), installs with `uv sync --locked --no-dev` into `/app/.venv` (on `PATH`) |
| Watch patterns | `apps/ai/**`, `!apps/ai/README.md` |
| Start | `python -m app.server`: reads `PORT`, binds one socket on `::` with `IPV6_V6ONLY=0` and runs uvicorn with the `app.main:create_app` factory on it. The dual-stack socket is intentional: Railway deployment health checks arrive over IPv4, while the private network may use IPv6. Do not replace it with `uvicorn --host ::`, which asyncio leaves IPv6-only (health checks fail with `service unavailable`), nor with `--host 0.0.0.0`, which drops IPv6. uvicorn handles `SIGTERM` gracefully: it waits up to 25 s (`timeout_graceful_shutdown`, set in `app/server.py`, so only this start command applies it; `npm run dev:ai` does not) for requests in flight, cancels what is left, then runs the application shutdown (section 19.8). No `main.py` exists, so Railpack cannot infer a start command |
| `PORT` | `8000`, set explicitly so `AI_SERVICE_URL` and the health check use the same port |
| Health check | `/health`, no auth, no model call |
| Replicas | 1; one uvicorn worker (enough for current traffic; the process is stateless, so adding replicas later needs no code change) |
| Restart | Railway default (`ON_FAILURE`), stored as `null` and not declared in IaC. `api` is the same, with `restartPolicyMaxRetries: 5` |
| Draining | `drainingSeconds: 30` (Railway defaults to 0 s, which cuts a model call in flight on every redeploy; a call takes at most two 12 s model requests). The conditional shutdown budget of section 19.8 depends on it; `npm run test:ai` fails if the budget's sum no longer fits |

Startup fails closed with `AI_SERVICE_ENV=production`: the process exits when
`AI_SERVICE_TOKEN` is shorter than 32 characters, `AI_PROVIDER` is unset or
not registered (currently `openai` or `disabled`), or the selected provider's
own requirements fail (`AI_PROVIDER=openai` lacks `AI_MODEL` or
`AI_PROVIDER_API_KEY`). Production also hides `/docs` and `/openapi.json`.

### 19.3 Variables

| Service | Variable | Secret | Value |
|---|---|---|---|
| `ai` | `AI_SERVICE_ENV` | No | `production` |
| `ai` | `PORT` | No | `8000` |
| `ai` | `AI_PROVIDER` | No | `openai` (`disabled` keeps the service up with interpretation unavailable) |
| `ai` | `AI_MODEL` | No | `gpt-5.6-luna` |
| `ai` | `AI_PROVIDER_API_KEY` | Yes, `preserve()`, sealed | Production key for the configured provider (an OpenAI key today), never copied from a local `.env` |
| `ai` | `AI_SERVICE_TOKEN` | Yes, `preserve()`, sealed | ≥ 32 random characters, for example `openssl rand -base64 48` |
| `api` | `AI_SERVICE_URL` | No | `http://ai.railway.internal:8000` (`http`: the private network is already encrypted) |
| `api` | `AI_SERVICE_TOKEN` | Yes, `preserve()`, sealed | Same value as on `ai` |
| `api` | `AI_REFINEMENTS_PER_SESSION` | No | Unset (default 10) |

Every route except `/health` requires `Authorization: Bearer <AI_SERVICE_TOKEN>`
(constant-time comparison; with no token configured those routes reject every
request). The token is never logged and is not a model-provider credential. Rotating
it needs both services updated: set the new value on `ai` and `api`, then
redeploy both; requests between the two deploys fail as AI unavailable (Mix
and Discover are unaffected).

The service sends the configured provider the versioned system prompt and the
user's request text only (12 s per model request, at most two requests when the
first output is invalid); it never logs prompts or model output. With the
current OpenAI adapter requests also use `store=false` and SDK retries off. `api` waits up to 30 s for `ai`.

Known benign log line: the OpenAI SDK's HTTP client logs one INFO line per
model request, for example
`INFO:httpx2:HTTP Request: POST https://api.openai.com/v1/responses "HTTP/1.1 200 OK"`.
It contains the method, URL and status only (no prompt, output, headers or
credentials) and is left as is.

### 19.4 Health

`GET /health` returns `200 {"status":"ok","intentInterpretation":"available"}`
(`"unavailable"` with `AI_PROVIDER=disabled`). It proves the process is up and
the configuration was accepted at startup; it never calls the model provider, so it says
nothing about the key, billing or model access. Railway runs it only during a
deploy. `GET /api/health` on `api` does not check `ai`, so an `ai` outage never
blocks an `api` deploy.

### 19.5 Limits

The public endpoints that call the AI service, `POST /api/ai/sessions` and
`POST /api/ai/sessions/:id/refinements`, share the rate-limit bucket `interpret`
(default 30 per 10 minutes per client, fail-closed). Refinements are also capped
per session by `AI_REFINEMENTS_PER_SESSION` (default 10). A refinement sends the
AI service only the session's AI-safe intent, the positions or user-authored
artist names to keep, and the user's refinement text; never tracks, provider IDs
or destination state. There is no global cap across clients, so the OpenAI
project budget is the spending backstop and a **prerequisite** for keeping
`AI_PROVIDER=openai` in production: the production OpenAI project (the current provider) has an
enforced monthly hard limit of USD 5 (requests fail once it is reached; not
alert-only) with notifications at 50 %, 80 % and 100 %. When the limit is hit,
`ai` reports the provider as unavailable and `api` answers `AI_UNAVAILABLE`;
Mix and Discover are unaffected. Raise it deliberately, never to unblock an
unexplained spike.

Other Create with AI endpoints on `api` (none of them call the AI service):
clarification answers (`POST /api/ai/sessions/:id/clarification`) use the
existing `resolve` bucket; `Create playlist` (`POST /api/ai/sessions/:id/generate`)
uses the existing `generation` bucket and generation concurrency limits, like
Mix and Discover; `GET /api/ai/sessions/:id` is a Redis-only read without a
bucket.

### 19.6 Feature gate and kill switches

Web entry point: `/create/ai` and its navigation item are compiled into
production builds only when `VITE_AI_CREATION_ENABLED=true` is in the
`build:web` step of `deploy-web.yml` (development builds show it by default).
Without it, a direct visit to `/create/ai` redirects to `/` and the SPA sends no
`/api/ai/*` request. The flag is a build-time value: changing it needs a new
web build and deploy, and it is not a runtime kill switch. Production builds
set it to `true`; it was enabled only after the provider-backed production
smoke (Guest and Spotify Mode) and the VoiceOver check had passed.

| Problem | Action | Effect |
|---|---|---|
| Hide the feature fast | Cloudflare → `melofuse-web` → Deployments → roll back to the last version built without the flag, or `npm exec --no -- wrangler rollback --config apps/web/wrangler.jsonc` | No rebuild; then remove the flag from `deploy-web.yml` so the next deploy keeps it hidden |
| Hide the feature durably | Remove `VITE_AI_CREATION_ENABLED` from `deploy-web.yml` and push | Next web deploy has no `/create/ai` |
| Too much AI traffic | `RATE_LIMIT_OVERRIDES=interpret=1/3600` on `api` | `api` redeploys; interpretations nearly stop |
| `api` ↔ `ai` integration | Unset `AI_SERVICE_URL` on `api` | `api` redeploys; every `/api/ai/sessions` route, including generate, publish, transfer and refinements of existing sessions, answers `503 AI_UNAVAILABLE` without any network call |
| `ai` or model-provider problem | `AI_PROVIDER=disabled` on `ai`, or stop the `ai` deployment | Interpretation unavailable; `api` answers `AI_UNAVAILABLE`, Mix/Discover unaffected |
| Bad `ai` release | Railway → `ai` → Deployments → roll back to the previous successful deployment | Previous image serves again; nothing to migrate |
| Leaked or suspect provider key | Revoke the key in the provider dashboard (OpenAI today), then set a new sealed `AI_PROVIDER_API_KEY` on `ai` | Calls fail as unavailable until `ai` redeploys with the new key |

None of these touches PostgreSQL; AI sessions in Redis expire on their own
within 30 minutes. Removing the `ai` service is never required for a rollback.

### 19.7 Rollout order

Deployment order (dependencies first; each step is its own reviewed change):

1. OpenAI project budget with an enforced monthly hard limit and
   notifications (section 19.5). Done before any production model call.
2. Service `ai` from `camilasabino/melofuse` (`main`) with the
   settings of section 19.2, variables of section 19.3 (secrets sealed,
   entered from stdin or the dashboard, never on a command line) as one staged
   change, and no domain. Confirm the deploy health check passed and that `ai`
   has no public domain or TCP proxy. The original service was created with
   Wait for CI on. Live source is section 4.9: autodeploy off and no
   `checkSuites`.
3. `AI_SERVICE_TOKEN` (sealed, same value) and `AI_SERVICE_URL` on `api` as one
   staged change; `api` redeploys. Run the Mix/Discover smoke tests
   (section 13).
4. `.railway/railway.ts` declares `ai` and the `api` AI variables (secrets as
   `preserve()`); `npm run check:railway` passes and `railway config plan`
   shows only the known drift of section 4.3.
5. With the web flag still off, an authorized real-model smoke through the
   API, then an authorized provider-backed smoke (Guest and Spotify Mode,
   including refinement and an explicit publish), then the VoiceOver check.
6. Add `VITE_AI_CREATION_ENABLED=true` to the `build:web` step of
   `deploy-web.yml` and push.
7. Through the public `/create/ai` UI, a Guest smoke and a Spotify
   reauthorization smoke (revoked access, `Save to Spotify`, `Connect
   Spotify`, return to the restored session without an automatic publish).

Steps 1–6 are complete in production; the web build sets
`VITE_AI_CREATION_ENABLED=true`.

`railway config apply` is not used for this service: its plan always contains
the Redis memory-cap removal of section 4.3. Change `ai` explicitly (dashboard
or CLI), review each change, and keep `.railway/railway.ts` in sync so the
plan stays at the known drift.

### 19.8 Tracing (OpenTelemetry)

The AI service can export traces (requests, use cases, model invocations;
metadata only). **It is off in production and no destination exists**: no
`OTEL_*` variable is set on `ai`, and traces cannot be viewed anywhere until a
backend is chosen and configured in a separate, authorized change. Variables,
units, defaults, rejected variables, privacy, failure and shutdown behavior:
[`apps/ai/README.md`](../apps/ai/README.md), "Tracing (OpenTelemetry)".

Enabling it later (one reviewed, staged change on `ai`, after choosing a
backend and reviewing its data handling):

| Variable | Secret | Value |
|---|---|---|
| `OTEL_SDK_DISABLED` | No | `false` |
| `OTEL_TRACES_EXPORTER` | No | `otlp` |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | No | Complete `https://…/v1/traces` URL of the backend (no credentials in the URL) |
| `OTEL_EXPORTER_OTLP_TRACES_HEADERS` | Yes, sealed, `preserve()` in IaC | Backend credentials as URL-encoded `name=value` pairs, entered from stdin or the dashboard, never on a command line |
| `OTEL_TRACES_SAMPLER_ARG` | No | Start at `0.1` and adjust (not a volume cap; see the README) |
| `OTEL_EXPORTER_OTLP_TRACES_TIMEOUT` | No | Unset (2 s) unless the backend needs up to 3 s |
| `OTEL_RESOURCE_ATTRIBUTES` | No | Optional `service.version=<release>`; `deployment.environment.name` already defaults to `AI_SERVICE_ENV` |
| `AI_TELEMETRY_BACKEND` | No | Unset (`generic`). `langfuse` only together with the Langfuse traces endpoint and headers; see section 19.9 and the README, "Langfuse destination mapping" |

A mistake in these variables (bad URL, malformed headers, an unsupported
`OTEL_*` variable) stops startup with a message naming the variable, never its
value; the deploy health check fails and Railway keeps serving the previous
deployment. After a successful deploy, the only checks are that the backend
receives traces and that `ai` logs show no export errors; both are
non-destructive. Export problems after startup never affect responses,
readiness, or model calls; they only lose traces.

Shutdown against `drainingSeconds: 30`. The application's clean shutdown waits
up to 25 s for requests in flight (then cancels them; the client gets a 500),
then allows exports to start for 1 s, each with the export timeout (at most
3 s). That is a conditional budget of 29.1 s, not a guaranteed maximum. It holds
only if every export that starts ends within its socket timeout. The queue and
memory are always bounded, but an export's duration is not: DNS resolution
and a server that answers very slowly are not covered by the timeout, and a
started export cannot be cancelled. In that case the SDK waits for it (up to a
fixed 30 s join, a wait rather than a cancellation), and what ends the process
is Railway's `SIGKILL` 30 s after `SIGTERM`, not the SDK. Pending spans are
lost; requests have already finished. A hard limit for that case is still
pending. Details in the README, "Shutdown".

Rollback: set `OTEL_SDK_DISABLED=true` on `ai` (or delete the `OTEL_*`
variables; the application default is disabled) and let `ai` redeploy. With
tracing disabled no instrumentation is installed and there is no export thread
or telemetry network traffic. Nothing else depends on tracing, and no data
migration is involved.

### 19.9 Langfuse tracing destination (optional)

Langfuse receives the same metadata-only spans through its OTLP endpoint
(mapping and validation: [`apps/ai/README.md`](../apps/ai/README.md),
"Langfuse destination mapping"). **Status: implemented, tested against a
local loopback receiver, and verified once remotely with the synthetic smoke
(Langfuse Cloud US, 2026-10-02, reviewed manually in the UI; see "What to check
in Langfuse").** Production is not activated: no `OTEL_*` or
`AI_TELEMETRY_BACKEND` variable is set on `ai`. Three steps, each authorized
separately: project setup, one synthetic smoke, production activation.

#### Project, region and keys

1. Choose the Langfuse Cloud data region deliberately; nothing in the
   repository picks one. Each region has its own host (per the Langfuse
   OpenTelemetry documentation, read 2026-10-02): EU `cloud.langfuse.com`, US
   `us.cloud.langfuse.com`, Japan `jp.cloud.langfuse.com`, HIPAA
   `hipaa.cloud.langfuse.com`. The traces endpoint is
   `https://<host of the project's region>/api/public/otel/v1/traces`; use the
   host on which the chosen project was created.
2. Check the current plan limits on the [pricing page](https://langfuse.com/pricing)
   before activating. No paid plan, upgrade or self-hosted instance is part of
   this setup. The smoke adds three traces and ten observations.
3. Create the project's API key pair (public `pk-lf-…`, secret `sk-lf-…`); the
   Langfuse documentation places API keys under the project's settings. Never
   paste the keys into a chat, an issue, a commit, `apps/ai/.env.example`, or a
   command line, and never print them.

#### Local synthetic smoke (`npm run smoke:langfuse`)

Mechanics, budget and guarantees: [`apps/ai/README.md`](../apps/ai/README.md),
"Langfuse synthetic smoke". In short, it builds the real application and
telemetry pipeline in process with a synthetic model provider (never a real
one, whatever `AI_PROVIDER`, `AI_MODEL` or `AI_PROVIDER_API_KEY` say), sends
three requests, and exports ten observations once.

The smoke reads its destination only from the current shell; it does not load
`apps/ai/.env`. In a terminal you control (not a shared screen or a recorded
session), in zsh or bash:

```bash
printf 'Langfuse public key: '; read -rs lf_public; echo
printf 'Langfuse secret key: '; read -rs lf_secret; echo
export OTEL_EXPORTER_OTLP_TRACES_HEADERS="Authorization=Basic%20$(printf '%s:%s' "$lf_public" "$lf_secret" | base64 | tr -d '\n'),x-langfuse-ingestion-version=4"
unset lf_public lf_secret
export OTEL_EXPORTER_OTLP_TRACES_ENDPOINT="https://<host of the project's region>/api/public/otel/v1/traces"
```

`read -s` keeps the keys off the screen and out of the shell history, `printf`
is a shell builtin so the keys never appear in a process list, and `tr -d '\n'`
removes the line wrapping that GNU `base64` adds to long input. Do not run
`env`, `set -x`, or `echo` on these variables.

| Variable | Set by | Value |
|---|---|---|
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | Operator shell | Complete traces URL above (https; plain http only for loopback) |
| `OTEL_EXPORTER_OTLP_TRACES_HEADERS` | Operator shell, secret | `Authorization=Basic%20<base64(pk:sk)>,x-langfuse-ingestion-version=4` |
| `OTEL_EXPORTER_OTLP_TRACES_TIMEOUT` | Optional | Seconds; default 2, at most 3 |
| `OTEL_SDK_DISABLED`, `OTEL_TRACES_EXPORTER`, `AI_TELEMETRY_BACKEND` | Forced by the smoke | `false`, `otlp`, `langfuse` |
| `OTEL_TRACES_SAMPLER`, `OTEL_TRACES_SAMPLER_ARG` | Forced by the smoke | `parentbased_traceidratio`, `1` (requests carry no `traceparent`, so all three traces are sampled) |
| `OTEL_RESOURCE_ATTRIBUTES` | Forced by the smoke | `deployment.environment.name=telemetry-smoke` (Langfuse environment `telemetry-smoke`, separate from `production`) |

Forced values replace whatever the shell has. `OTEL_SERVICE_NAME` is read as
usual (default `melofuse-ai`). The unsupported variables listed in the README
(for example `OTEL_EXPORTER_OTLP_HEADERS`) stop the smoke before anything runs.

1. `npm run smoke:langfuse` validates the configuration, prints the plan and
   budget, and exits with status 1 without sending anything. Errors name the
   variable, never its value.
2. Only with explicit authorization for that run (LF4):
   `npm run smoke:langfuse -- --confirm`. It prints the responses, the
   synthetic model calls, the observations handed to the exporter, how many
   export calls Langfuse acknowledged with HTTP 2xx, and the three trace IDs
   (Langfuse uses the OpenTelemetry trace ID, in hex, as its trace ID). Exit
   status 0 means every export call was acknowledged; it does not prove
   ingestion. On failure it exits with status 1 and is not retried: a rerun is
   a new, separately authorized command that creates three new traces.
3. Afterwards: `unset OTEL_EXPORTER_OTLP_TRACES_HEADERS OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`
   or close the terminal.

One `WARNING` line from `app.observability.model_call_log` with
`"result": "invalid_output"` is expected: it is the first, deliberately invalid
synthetic attempt of the recovered retry.

#### What to check in Langfuse (LF4)

Check in the UI or an authorized read API. The single remote smoke run
reported 3 HTTP 200 responses, 4 synthetic model calls, 10 observations (6
`span`, 4 `generation`) and one acknowledged export call. In the UI all 10
observations and 3 root observations were seen, and the recovered-retry trace
was inspected in detail (hierarchy, per-attempt level and tokens, 784-token
trace total as the sum of both generations, metadata, model, empty input and
output). The interpretation and refinement traces were not inspected
observation by observation, nor were trace names, cost display, resource
attributes or the filter recipes below; treat those rows as expectations.

| Area | Expected for the three printed trace IDs |
|---|---|
| Grouping | Three traces, environment `telemetry-smoke`, trace names from the root spans: `POST /v1/intent/interpret`, `POST /v1/refinement/plan`, `POST /v1/intent/interpret` |
| Hierarchy | 10 observations: each trace is request span → use-case span (`melofuse.ai.interpret` or `melofuse.ai.refine`) → generations; 1, 1 and 2 generations |
| Types | 6 `span`, 4 `generation`; the use-case span is not a generation |
| Model | Every generation shows `synthetic-smoke-model-v1` (the response model); `gen_ai.request.model` = `synthetic-smoke-model` only under `metadata.attributes` |
| Tokens | Input/output per generation: interpretation 101/11, refinement 202/22, recovered retry 303/33 then 404/44. No usage on request or use-case spans; any trace total equals the sum of its generations (707/77 for the retry), never double |
| Metadata | `operation`, `prompt_version` (current `intent-v7` and `refinement-v6`), `provider` = `melofuse.synthetic`, `attempt`, `result`; use cases add `outcome` = `interpreted`. Other allowlisted attributes under `metadata.attributes`, resource under `metadata.resourceAttributes` (`service.name`, `deployment.environment.name`) |
| Recovered error | Retry trace: attempt 1 level `ERROR`, `result` and `error_type` = `invalid_output`, with its own tokens; attempt 2 not an error, `result` = `ok`; the use case `completed`/`interpreted` and the request status 200, neither an error. No status message anywhere |
| Content | Input and output empty on every observation; no user, session, tags, prompt text, headers or keys |
| Cost | Usually empty: `synthetic-smoke-model-v1` matches no Langfuse model definition, and Langfuse computes cost only when usage exists and the model matches a definition ([token and cost tracking](https://langfuse.com/docs/observability/features/token-and-cost-tracking)). Missing cost here is expected and not an integration failure; do not add a model definition for the fictitious model. For real models, cost is Langfuse's estimate from recorded usage, not provider billing |

If traces are missing, report the smoke's acknowledgement counts and the
redacted exporter log lines; do not rerun, switch region or project, or extend
the budget without new authorization.

Filter recipes for later analysis (verify that each filter exists in LF4;
denominators are always sampled traffic, not all traffic):

- Use-case outcomes: observations named `melofuse.ai.interpret` or
  `melofuse.ai.refine`, grouped by metadata `result`, `outcome`,
  `error_code`. Denominator: sampled requests that reached the use case
  (401/422 requests have none).
- Attempt outcomes: generations grouped by metadata `result` and `attempt`.
  Denominator: sampled model invocations; a recovered retry contributes two
  generations to one successful use case, so attempt failure rates are not
  request failure rates.
- Latency: request spans for end-to-end time, generations for model time.
- Tokens: usage per generation; never average trace totals as per-call usage.
- Comparisons: by metadata `prompt_version` and by environment. Traces cannot
  show that one prompt version is more accurate.

#### Limitations that remain

- Sampling is head-based and not a volume cap (README, "Sampling"): the
  application default ratio is 1.0, errors are sampled at the same ratio, and
  callers with sampled `traceparent` headers are always exported. Langfuse
  totals are sampled totals.
- Shutdown (section 19.8): the timeout is a socket timeout, not a wall-clock
  bound; DNS resolution and slow responses are not covered. The smoke exports
  at application shutdown through the same window, so a hung export can keep
  it waiting up to the SDK's 30 s join, and it then reports the export as
  missing.
- Delivery is never guaranteed and not exactly once: a failed batch is dropped,
  and the exporter can resend a request after a connection error or a retryable
  status even if Langfuse had already received it.
- Unchanged OTel limitations: the process-wide `BackgroundTask` patch and its
  per-app isolation, parsed-but-unused caller baggage, the unverified real
  OpenAI cancellation path, legacy HTTP attribute names.
- Smoke coverage is three paths (interpretation, refinement, one invalid-output
  retry) with a fictitious model. Timeouts, rate limits, unavailable or
  disabled providers, clarifications, rejected requests, upstream
  `traceparent`, real model names and cost are covered only by local tests or
  not at all. Langfuse-side behavior beyond the single smoke (handling of
  resent spans, rate limits, retention, real-model cost) is unverified.

#### Production activation (separate, after a verified smoke)

Prepared for review, not executed. Enabling it exports the metadata of every
sampled real request from then on (never prompts or outputs). No real model
request is needed to validate the transport.

1. Confirm the smoke result in Langfuse, the plan limits, the data-handling
   decision in `docs/engineering/ai-data-handling.md`, and the sample ratio.
   Confirm too that the `ai` deployment already runs the release containing
   the Langfuse mapping with tracing still disabled; the variables below must
   never be set on an image without it (it would ignore
   `AI_TELEMETRY_BACKEND` and export unmapped spans).
2. One staged change on `ai`, in this order (section 19.7: explicit dashboard
   or CLI change; never put a secret on a command line, and never run
   `railway variable list`, `--kv` or `--json` against `ai`, which print raw
   values):

   1. Set every variable below without deploying: each
      `railway variable set --service ai --skip-deploys` call (or the
      dashboard's staged changes). The header goes in through
      `railway variable set OTEL_EXPORTER_OTLP_TRACES_HEADERS --stdin --skip-deploys`
      with the value piped from the recipe above (built with
      `printf 'Authorization=Basic%%20%s,x-langfuse-ingestion-version=4'`).
   2. Seal `OTEL_EXPORTER_OTLP_TRACES_HEADERS` in the dashboard.
   3. Trigger exactly one deploy explicitly (the dashboard's Deploy button for
      the staged changes, or `railway redeploy --service ai`). Do not let any
      individual `variable set` deploy, and do not trigger a second deploy
      while the first is building.

   | Variable | Secret | Value |
   |---|---|---|
   | `OTEL_SDK_DISABLED` | No | `false` (application default `true`) |
   | `OTEL_TRACES_EXPORTER` | No | `otlp` (default `none`) |
   | `AI_TELEMETRY_BACKEND` | No | `langfuse` (default `generic`) |
   | `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | No | `https://<host>/api/public/otel/v1/traces` |
   | `OTEL_EXPORTER_OTLP_TRACES_HEADERS` | Yes, sealed | Same shape as the smoke, preferably from a production-only key pair |
   | `OTEL_TRACES_SAMPLER_ARG` | No | Reviewed ratio, for example `0.1` (default `1.0` exports every request) |
   | `OTEL_EXPORTER_OTLP_TRACES_TIMEOUT` | No | Unset (2 s) |
   | `OTEL_RESOURCE_ATTRIBUTES` | No | Unset or `service.version=<release>`; the environment defaults to `production` |

3. Declare every variable in the table above with `preserve()` in
   `.railway/railway.ts`, including the non-secret ones, so a plan keeps the
   live values without copying them into the file. `npm run check:railway`
   passes.
4. After the deploy: the health check passed (a configuration mistake stops
   startup and Railway keeps the previous deployment), `ai` logs show no export
   errors, and traces of real requests appear under environment `production`.
   Do not send prompts to production to test telemetry.

Rollback: `OTEL_SDK_DISABLED=true` on `ai` (or delete the variables above) and
let it redeploy; with tracing disabled there is no instrumentation, export
thread or telemetry traffic. A leaked key: revoke it in the Langfuse project
settings, then set a new sealed header. Rollback stops new exports; data
already in Langfuse stays there until it is deleted in Langfuse.

### Real-model evals (manual, paid)

Real-model evals are never part of CI. The `test-ai` job uses fakes only and
needs no `AI_PROVIDER_API_KEY`. Locally, the eval runs only as
`ALLOW_PAID_AI_EVALS=true npm run eval:ai -- --confirm` with a real (non-`disabled`)
`AI_PROVIDER`, `AI_MODEL` and the provider's credential (`AI_PROVIDER_API_KEY`)
configured; the provider is built through the same registry as the service. The runner
refuses before any request if any of them is missing, or if `ALLOW_PAID_AI_EVALS` is persisted in `apps/ai/.env`
(flags are never abbreviated: `--confirm` must be written in full). `--suite intent` (default) or
`--suite refinement` selects the dataset. A run uses the production prompt, output schema,
validation and attempt bound, is capped at `cases × 2` model requests, and stops on the first rate-limit or unavailable-provider error.

Each run writes one JSON report to `apps/ai/evals/results/` (gitignored, local only): suite,
configured provider, configured and returned model, prompt and dataset versions with their SHA-256, provider-neutral run settings (attempt bound, call timeout),
pass/fail per case, failed and errored case ids, model requests (every request, including invalid
outputs and retries), retries, input/output/total tokens as reported by the provider and whether
usage was complete (never estimated). It never contains secrets or raw provider responses; the
normalized structured output is kept only for cases that failed an expectation.

No GitHub eval workflow exists yet. If one is added, it must be a separate
`.github/workflows/ai-eval.yml` whose only trigger is `workflow_dispatch` (no
`push`, `pull_request`, `schedule` or `workflow_call`), and whose job declares
`environment: ai-evals`. Manual setup before that workflow exists:

1. Repository → Settings → Environments → New environment `ai-evals`.
2. Enable **Required reviewers** and add yourself. The repository is public, so
   required reviewers are available on every GitHub plan. Leave **Prevent
   self-review** off while you are the only reviewer, or the run cannot be
   approved.
3. **Deployment branches and tags** → Selected branches → `main` only.
4. Add `AI_PROVIDER_API_KEY` as an **environment secret** of `ai-evals`, never as a
   repository secret, so only approved jobs in that environment can read it.
5. Optionally set a spending limit for the project in the model provider's dashboard.

## 20. Spotify previews (Mix and Discover, Spotify Mode)

In Spotify Mode, Mix and Discover generate a temporary preview and write to
Spotify only on an explicit Save to Spotify. Nothing is created on Spotify
when a preview is generated.

### 20.1 Endpoints

All routes require the session cookie and the origin/CSRF guard. They are in
`apps/api/src/presentation/controllers/previews.controller.ts`.

| Route | Purpose | Limits |
|---|---|---|
| `POST /api/previews/mix` | Generate a Mix preview (JSON or NDJSON progress) | `generation` bucket, generation concurrency |
| `POST /api/previews/discover` | Generate a Discover preview | same |
| `GET /api/previews/:previewId` | Read the preview and its save outcome | none |
| `POST /api/previews/:previewId/save` | Publish the stored preview to Spotify | `publish` bucket (new attempts only), generation concurrency |

Save never regenerates: it publishes the stored tracks, order and recipe, and
it creates at most one Spotify playlist per preview. Spotify has no
idempotency key for playlist creation, so after an ambiguous create Melofuse
reports `publish_incomplete` (`outcome_unknown`) and never retries.

Create with AI uses the same preview → explicit publish pattern through
`/api/ai/sessions` (generate, then publish), not `/api/previews/*`.

#### Removing songs before saving or transferring

Listeners can remove songs from an unsaved result in Mix, Discover and Create
with AI, in both modes. The stored result and its recipe never change: the
removals are a client-side selection over the result, and saving, publishing
or transferring sends the kept songs.

| Flow | Request field | Server check |
|---|---|---|
| Save a preview (`POST /api/previews/:previewId/save`), publish or transfer a Create with AI playlist | `trackSelection`: kept `{position, trackId}` occurrences of the result, ascending | Every occurrence must match the stored result at that position; otherwise `422 TRACK_SELECTION_INVALID` before any claim, quota or provider call. Omitted means the whole result |
| Guest transfer (`POST /api/transfers`) | `trackPositions`: kept 1-based positions, ascending | Positions must exist in the signed playlist; the transfer token stays free of Spotify identifiers |

- The Library entry records the saved track count and duration; the recipe
  keeps the original generation parameters, so Reuse recipe generates the
  original size again.
- A save that already started keeps the selection it started with; later
  requests, including one from another tab with a different selection, reuse
  that attempt. A `published` or `publish_incomplete` destination carries the
  kept `positions`, and the browser renders the settled playlist from them
  rather than from its own selection.
- A Create with AI `transfer_prepared` destination records the kept
  `positions`. A transfer request for another selection prepares a new
  Soundiiz link, and the browser only shows a prepared link whose positions
  match the current selection.
- `positions` is omitted when the whole result was kept, so records written
  before this feature and responses to clients that do not curate are
  unchanged.
- Applying a Create with AI refinement keeps songs the listener removed out of
  the new version when they reappear, matched by track.
- Removals are not sent while editing. Redis only holds the kept `positions`
  of a destination: for 24 hours in a Spotify Mode save outcome and until the
  session expires in Create with AI. The tab's session storage keeps the
  removed positions (Spotify Mode and Create with AI, the latter with a hash of
  the result version) or the removed songs of the Guest result it already
  stores.
- Deploy the API before the web app: the previous API rejects
  `trackSelection`. Existing previews, AI sessions and tab storage stay
  readable. A tab still running the previous bundle cannot parse a destination
  that carries `positions`, which only a curating client produces; reloading
  it fixes that.

### 20.1a Preview playback (Embed and Connect)

Spotify Mode can play a generation preview in the browser without saving first.
Library never embeds or Connect-plays a saved creation.

| Mode | Mechanism | API |
|---|---|---|
| Listen here | Spotify Embed (iFrame API) in the web app | No Melofuse playback API; the embed talks to Spotify |
| Play on a device | Spotify Connect | `GET /api/player/devices`, `POST /api/player/play` |

Removing songs changes what the next playback request uses. A song already
loaded in Listen here keeps playing until the listener picks another one, and a
queue already started on a device is not modified: Spotify keeps the sequence
it received, and starting playback again sends the kept songs.

Connect needs the signed-in user's token and the existing scopes
`user-read-playback-state` and `user-modify-playback-state`. Unsaved previews
start playback with track `uris`; a published playlist may use a playlist
`contextUri`. Spotify Premium is required for Connect (and for reliable
in-page listening). Known residual limits include Spotify’s own `is_restricted`
devices, HTTP 429 mapping on playback calls, embed autoplay policies, and
native Spotify chrome that Melofuse does not control.

### 20.2 Configuration

Previews need no environment variable of their own and no PostgreSQL
migration. They rely on the existing production configuration:

- `REDIS_URL` (required by startup validation, section 8.6). With
  `NODE_ENV=production`, coordination writes (preview save claim,
  destination records, create-with-AI claims) fail closed: if Redis is not
  ready they return `503 SERVICE_UNAVAILABLE` instead of falling back to
  process memory. Outside production they fall back to memory.
- `RATE_LIMIT_OVERRIDES` stays optional and unset. `publish=<limit>/<seconds>`
  is a valid entry. Check in the Railway dashboard that no override sets
  `publish` unintentionally; the IaC does not manage this variable.

### 20.3 Redis keys, TTL and memory

| Key | Contents | TTL | Size |
|---|---|---|---|
| `melofuse:preview:spotify:v1:{id}` | owner, playlist (≤ 50 tracks), seeds, recipe | 30 minutes, fixed from creation, never extended | ≈ 30–45 KB; hard cap 128 KB (`503` above it) |
| `melofuse:preview:spotify:v1:{id}:destination` | owner, save status, attempt id, Spotify id and link, timestamps | 24 hours from the last write | < 1 KB |
| `melofuse:preview:spotify:v1:{id}:claim` | random claim id | 30 s lease, renewed every 10 s | bytes |

Create with AI keys (`melofuse:ai:session…`, `…:destination-claim`) are
separate. The destination record outlives the preview on purpose, so an
expired preview still reports how its save ended.

Memory at current scale: a user can create about 12 previews per 10 minutes
(`generation` bucket), so about 36 live previews in 30 minutes (≈ 1.6 MB), plus
at most 12 destination records per 10 minutes over 24 hours (1,728 records,
< 1.7 MB). This is small against the 256 MiB `maxmemory`. Under
`noeviction`, writes fail with `OOM` when Redis is full: preview creation and
save return `503`, and no key is evicted. Watch `used_memory` and
`request_limit.store_unavailable` as in section 6.

Every preview, destination and Create with AI record carries a `version`. A
record with a different version is treated as missing (`404`, shown as
expired); there are no compatibility readers, and a shape change bumps the
version.

### 20.4 Publish quota

The `publish` bucket (12 attempts per 10 minutes per user, fail-closed) is
shared by Create with AI publish and preview save. It is charged only when a
new publication attempt is about to start, after the claim is held and the
playlist is loaded. These calls do not consume it: `GET`, a repeated save
that returns a stored outcome, a save rejected because a claim is already
held (`409 PREVIEW_SAVE_IN_PROGRESS`), `404`, and validation errors.

Exceptional cases that do consume one unit:

- `409 PREVIEW_SAVE_IN_PROGRESS` after the quota was charged, when the claim
  lease is lost, or the attempt record cannot be started because another
  attempt exists, before any Spotify call;
- `503 SERVICE_UNAVAILABLE` after the quota was charged, when Redis fails
  while the attempt record is written (no Spotify call was made);
- a `429` from the bucket itself, by definition.

The unit is consumed before the conditional start of the attempt record, so
the two exceptional paths above can spend a unit without any publication
starting. They are rare (a lost lease, a Redis failure between claim and
start) and bounded by the 12-per-10-minutes limit.

Raising or lowering the limit: `RATE_LIMIT_OVERRIDES=publish=<limit>/<seconds>`
(a variable change redeploys the API).

### 20.5 Deployment

1. Confirm the local gates passed for the commits being shipped (full suite
   and, when Redis or publication coordination changed, the Redis integration
   tests); do not rerun them for a docs-only change.
2. Merge to `main` with green CI. One push triggers two independent
   deployments, because both wait on the same CI run:
   - Deploy Railway (section 4.10): when the tree diff touches the API watch
     patterns, the API builds, runs the pre-deploy migration, and receives
     traffic after `GET /api/health` returns `200`. `ai` deploys from the
     same workflow when its paths changed.
   - `deploy-web.yml` (section 3.1): it runs on every green push to `main`
     and redeploys the SPA from the same sources plus the rebuilt
     `@melofuse/contracts`.
3. Watch the Railway deployment until it is `SUCCESS` and the previous one is
   removed. Do not apply IaC unless `.railway/` changed.
4. Run the verification in section 20.6.

A docs-only commit does not redeploy the API (no watched path changes).

### 20.6 Verification

Non-destructive; no Spotify write and no generation:

- [ ] `GET /api/health` → `200`, `database: up`.
- [ ] Railway logs: no `Redis error` loop after boot, no startup validation
      error.
- [ ] Foreign origin is rejected before auth:
      `curl -si -X POST -H 'Origin: https://evil.example' -H 'Content-Type: application/json' -d '{}' https://api.melofuse.app/api/previews/mix`
      → `403`.
- [ ] No session cookie from the allowed origin → `401`:
      `curl -si https://api.melofuse.app/api/previews/AAAAAAAAAAAAAAAAAAAAAA -H 'Origin: https://melofuse.app'`
      (a 22-character id).
- [ ] The web still loads (hard reload on `/create/mix`).
- [ ] Optional, with an allowlisted session and the user's explicit
      decision: `GET /api/previews/<unknown 22-character id>` → `404
      PREVIEW_NOT_FOUND`.

Do not create a preview or a playlist in production to test it: functional
behavior is validated locally (see the section 13 intro).

### 20.7 Rollback

| Situation | Action |
|---|---|
| Problem after an API deploy | Roll back the API (Railway → `api` → Deployments → previous successful). The target must include the access policy (section 21.5) and expose `/api/previews/*`, because the web uses only those routes. Preview and Create with AI records expire on their own (30 min / 24 h); a record written under another version is treated as missing |
| Problem after a web deploy | Roll back the web to the previous successful deployment. The API does not depend on the web version |
| Publish abuse or Spotify quota pressure | `RATE_LIMIT_OVERRIDES=publish=1/3600` on `api` (redeploys) |
| Redis memory pressure | Section 6; previews and destinations expire on their own, nothing to purge |

There is no data rollback: Redis records expire and PostgreSQL is untouched.

### 20.8 Known limitations

- **Redis persistence.** Redis has no RDB/AOF (section 6). A Redis or API
  restart drops every preview, destination record and claim. Unsaved
  previews become `404` (shown as expired). A save running during the
  restart cannot record its outcome; the client sees `404` and the copy must
  say "it may have been saved, check Spotify". No duplicate is possible
  because the preview is gone.
- **Outcome recovery.** If Spotify succeeds but Redis cannot persist the
  outcome, the client still receives `published`, but a later `GET` or save
  settles the attempt as `publish_incomplete` (`interrupted`), possibly
  without a link. No retry is offered (the attempt start was durable before
  any Spotify call). If the rollback of a confirmed pre-creation rejection
  fails, the destination also settles as `interrupted` and blocks a
  legitimate retry; it fails on the safe side.
- **Ambiguous create.** A Spotify playlist may exist that Melofuse cannot
  confirm. It is reported, never retried or resolved.
- **Lease renewal.** A renewal failure only logs `lease_renew_failed`. After
  a Redis outage longer than the 30 s lease another request can settle the
  attempt as `interrupted` while the original continues and ends
  `superseded`. At most one playlist is still created.
- **Single replica.** The lease and fail-closed behavior assume one API
  replica, as in production today.
- **Account deletion** does not purge preview or destination keys; they
  expire on their own.
- **Statistics** count published playlists only; an unsaved preview is not counted.

## 21. Spotify access containment

Temporary containment while the app is on Spotify's Personal Tier:
Spotify-backed functionality, including Guest Mode, is closed to the public and
Guest transfer is off. Spotify stays the main provider and every feature stays in
the codebase. The goal is Business Tier, and lifting the containment is a
configuration change (section 21.6).

### 21.1 Configuration

| Setting | Where | Value | Effect |
|---|---|---|---|
| `GUEST_SPOTIFY_ACCESS_ENABLED` | `api` | `false` | Only allowlisted accounts reach Spotify-backed routes and Last.fm similar artists. Unset or empty behaves as `false`; an invalid value stops the API at startup |
| `SPOTIFY_ALLOWED_USER_IDS` | `api` | Spotify user IDs, comma-separated | The authorized accounts. Empty means nobody; the API logs a warning |
| `GUEST_TRANSFER_ENABLED` | `api` | `false` | No Soundiiz transfer, for anyone |
| `AI_SERVICE_URL` | `api` | `http://ai.railway.internal:8000` | Create with AI for allowed callers. Unset switches it off for everyone, including existing sessions (section 19) |
| `VITE_AI_CREATION_ENABLED` | `deploy-web.yml` | `true` | `/create/ai` exists in the production web build |

An account's Spotify user ID is the `spotifyId` stored for it in the `users`
table. The list is application configuration, independent of the Spotify
Dashboard's User Management, and an account needs both. Removing an ID takes
effect on the redeploy that the variable change triggers; its session cookie
stops granting access.

### 21.2 What stays public

Health, genre taxonomy, Spotify login and callback, `GET /api/auth/me`, logout,
Stats reset and account deletion (both still require a session),
`POST /api/terms/accept`, and the landing, terms, privacy and `/spotify-access`
pages. Genre taxonomy is independent of the access tier but, like every route
outside the exemptions of section 24.2, also requires acceptance of the Terms of
Use. Every other API route requires an allowed caller.

`GET /api/artists/similar` calls only Last.fm and requires an allowed caller too:
clause 2.5 of the [Last.fm API Terms](https://www.last.fm/api/tos) requires
Last.fm's prior written approval before giving public access to pages that use
its web services.

The login callback is the one path by which a signed-out caller still reaches
Spotify. It validates the OAuth `state`, applies the `login` rate limit (10
attempts per 10 minutes per client, fail-closed) and only then exchanges the code;
an invalid code ends there. A valid code also reads the account's profile. No
catalog content is returned.

For an account outside the allowlist the callback stores nothing: no profile and
no tokens. A new account is rejected with `auth_error=access_restricted`. An
existing one gets a session without any change to its stored data, so it can
still delete itself (or reset Stats) after its previous session expired; every
Spotify-backed route keeps answering `403`. This needs Spotify to still serve
`/me` for that account: if it answers `403` (for example after removal from User
Management), the account cannot sign in and deletion has to be done by hand.

### 21.3 Rollout

1. On `api`, before merging: set `SPOTIFY_ALLOWED_USER_IDS` and
   `GUEST_SPOTIFY_ACCESS_ENABLED=false` and `GUEST_TRANSFER_ENABLED=false`.
   Skipping the allowlist locks every account out once the new code is live. The
   AI variables and the `ai` service do not change.
2. Merge to `main` with green CI. `api` and the web deploy independently.
3. Confirm the new `api` deployment is the active one. If it fails to start,
   Railway keeps serving the previous deployment, which is still public.
4. Run section 21.4.
5. `railway config plan` must not list `SPOTIFY_ALLOWED_USER_IDS`
   (`preserve()` keeps the dashboard value) and must not delete the preserved
   `ai` telemetry variables (section 4.3).

Between the two deploys, an old web bundle against the new API shows forms that
answer with errors, and a new web bundle against the old API behaves as
unrestricted. Neither widens what the API allows.

### 21.4 Verification

Signed out, no session cookie:

- [ ] `GET /api/auth/me` returns `{"user":null,"spotifyAccess":false}`.
- [ ] `GET /api/artists/search?q=test`, `GET /api/tracks/search?q=test` and
      `GET /api/artists/similar?name=test` return
      `401 SPOTIFY_ACCESS_RESTRICTED`.
- [ ] `POST /api/transfers` with the production `Origin` returns `401`.
- [ ] `GET /api/health` returns `200`.
- [ ] `GET /api/genres` returns `403 TERMS_ACCEPTANCE_REQUIRED` with the current
      Terms version. The route is outside the access tier but not exempt from
      acceptance (section 24.2), so it answers `200` only with a session that
      accepted the current Terms or with the `melofuse_terms` cookie.
- [ ] The landing explains that creating requires an authorized account; `/create`
      keeps its options and explains access; `/create/mix` and `/create/ai` show the
      access notice.

With an existing account that is not allowlisted (only if one is available):
signing in lands on `/create` with the access notice and the account menu offers
`Disconnect Spotify`.

With an authorized account: `GET /api/auth/me` reports `spotifyAccess: true`,
Mix, Library and the Create with AI form load. Do not submit a prompt without
approval for that paid run.

### 21.5 Rollback

Do not roll `api` back to a deployment that predates the access policy: it
restores anonymous access, whatever the variables say. A deployment in which
similar artists was still public reopens that route.

| Problem | Action |
|---|---|
| The owner is locked out | Correct `SPOTIFY_ALLOWED_USER_IDS` |
| A defect in the new API | Fix forward. If that cannot be done quickly, remove the active `api` deployment: the static pages stay up and nothing reaches Spotify |
| A defect in the new web | Fix forward, or roll the web back; the API still enforces access, and an older bundle shows forms that answer with errors |

### 21.6 Lifting it

The flag also opens every route that calls Last.fm, so it needs Last.fm's
written approval for public access (section 21.2) as well as Business Tier. Once
both are granted:

1. Set `GUEST_SPOTIFY_ACCESS_ENABLED=true` on `api` and in
   `.railway/railway.ts`, and update the expectation in
   `apps/api/src/config/railway-iac.spec.ts`. The web follows what the API
   reports; it needs no rebuild.
2. Update the copy that names the current tier: `spotifyAccess.whyBody`
   (EN/ES/PT-BR) and the access sentence under the link in the root README.

`GUEST_TRANSFER_ENABLED` is a separate decision and stays `false` until it is
taken; the same three places apply.

## 22. Releasing the Spotify content minimization

Migration `20261210000000_minimize_spotify_content` deletes stored track lists,
covers, artist images and preview links. That migration kept the columns so the
previous release kept working; migration `20261213000000` later dropped them
(section 22.5). Sections 22.1 to 22.4 describe the first release.

### 22.1 Compatibility

| Combination | Behavior |
|---|---|
| Previous API, new web | Works; placeholders instead of covers and artist images |
| New API, previous web | Works; placeholders, and a Library preview that fails to load shows nothing. Reload open tabs |
| Previous API, migrated database | Works; Library previews have no stored songs. Its writes store Spotify content again |
| New API, migrated database | Target state |
| New API, database not migrated | Not possible: the pre-deploy migrates before the new version starts |

### 22.2 Backup and retention

The dump holds the content being deleted, plus account data and tokens. Take
one, keep it on the local encrypted disk only, outside cloud sync and Time
Machine, and **delete it within 5 days of the release at the latest**, or as soon as
the checks of section 22.3 pass and no restore is needed.

Open the tunnel of section 7, then dump with a PostgreSQL 18 client from Docker:

```sh
mkdir -p "$HOME/Backups/melofuse-minimization"
chmod 700 "$HOME/Backups/melofuse-minimization"
tmutil addexclusion "$HOME/Backups/melofuse-minimization"

railway run -s postgres -- sh -c 'docker run --rm \
  -e PGUSER -e PGPASSWORD -e PGDATABASE \
  -v "$HOME/Backups/melofuse-minimization:/backup" postgres:18-alpine \
  pg_dump --host=host.docker.internal --port=55432 --format=custom --no-owner \
  --file=/backup/pre-minimization.dump'
```

Verify it with the restore drill of section 7. Restoring it brings the deleted
content back, so it needs explicit approval and is meant only for lost user data.

### 22.3 Sequence

Authorized accounts are the only writers, so nobody generates, saves, syncs or
renames between step 1 and step 6.

1. Open the pull request and wait for green checks (`test-api` runs the
   migration against PostgreSQL 18).
2. Take the backup (section 22.2) and keep the tunnel open.
3. Record the totals the migration must preserve:

   ```sql
   SELECT count(*) AS playlists,
     sum(COALESCE("syncedTrackCount", NULLIF("trackCount", 0),
       CASE WHEN jsonb_typeof("tracks") = 'array'
            THEN jsonb_array_length("tracks") END, 0)) AS songs
   FROM playlists;
   SELECT count(*), sum("useCount") FROM seed_usages;
   SELECT sum("artistMixCount"), sum("genreMixCount") FROM user_usage_stats;
   ```

   Run SQL through the tunnel with
   `railway run -s postgres -- sh -c 'psql -h 127.0.0.1 -p 55432 -v ON_ERROR_STOP=1'`.
4. Merge to `main`. The web and the API deploy independently, usually the web
   first. Railway waits for CI, builds, runs `prisma migrate deploy` while the
   previous API serves, and switches after `/api/health` answers.
5. Confirm that the active `api` deployment is the merge commit and the previous
   one is removed.
6. Remove anything written during the switch, from the repository root:

   ```sh
   railway run -s postgres -- sh -c 'psql -h 127.0.0.1 -p 55432 -v ON_ERROR_STOP=1 \
     -f apps/api/prisma/maintenance/scrub-spotify-content.sql'
   ```

7. Check that both counts below are `0` and that the totals match step 3
   (`songs` is now `sum("trackCount")`):

   ```sql
   SELECT count(*) FROM playlists WHERE "imageUrl" IS NOT NULL OR "tracks" <> '[]';
   SELECT count(*) FROM seed_usages WHERE "imageUrl" IS NOT NULL;
   ```

8. With an authorized account, open Library (covers), one preview and Stats.
9. Close the tunnel and schedule the deletion of the dump.

| Failure | State | Action |
|---|---|---|
| The migration fails | Nothing changed (it runs in one transaction) and the previous API serves. Later deploys stop with `P3009` | Fix it, then run `prisma migrate resolve --rolled-back 20261210000000_minimize_spotify_content` against production through the tunnel before redeploying |
| The migration succeeds, the new API does not start | The previous API serves the migrated database | Fix forward, then run steps 5 to 7 |
| `Deploy Web` fails | May also hold back the API deploy (section 3.1) | Re-run the workflow |

Resolving a failed migration, from the repository root with the tunnel open:

```sh
railway run -s postgres -- sh -c 'DATABASE_URL="postgresql://$PGUSER:$PGPASSWORD@127.0.0.1:55432/$PGDATABASE" \
  npm exec -w @melofuse/api -- prisma migrate resolve --rolled-back 20261210000000_minimize_spotify_content'
```

### 22.4 Rollback

Fix forward. If that cannot be done quickly, remove the active `api` deployment
(section 21.5). Rolling `api` back to a release that predates the content
minimization (commit `f06207f`) stopped being possible with section 22.5: that
release reads the dropped columns and fails on every playlist query.

### 22.5 Dropping the legacy columns

Migration `20261213000000_drop_legacy_spotify_content_columns` removes the
columns that migration `20261210000000` emptied and the Prisma schema ignored
(`@ignore`) since commit `f06207f`:

| Column | Original purpose |
|---|---|
| `playlists.tracks` | The stored track list of a playlist |
| `playlists.imageUrl` | The stored playlist cover |
| `playlists.syncedTrackCount` | Song count that releases before the minimization preferred over `trackCount` |
| `seed_usages.imageUrl` | The stored artist image of a Stats seed |

`users.imageUrl` (the profile image, read and written by the sign-in) and
`users.email` (emptied by migration `20261211000000`, a separate legacy column
outside this change) are not touched.

The migration is one transaction. It first counts residual data: any
`tracks` other than `[]`, any non-null `imageUrl`, and any `syncedTrackCount`
that differs from `trackCount`. If a count is above zero it raises an error that
names the counts and drops nothing. Only then does it drop the four columns.
Accounts, encrypted credentials, playlist rows and recipes, Stats counters and
Terms acceptance records are not read or written by it.

**Why the running release keeps serving.** Every release from `f06207f` on
excludes these columns from its Prisma queries (`@ignore`) and writes none of
them, so dropping them changes nothing it does. The pre-deploy runs the migration while that release
serves, so it must be one of them; `git merge-base --is-ancestor f06207f <sha of
the active api deployment>` must succeed. A release older than that reads the
columns and would fail. This is the only contracting migration of the project:
an older release cannot serve afterwards.

**Preflight (owner, before merging).** Read-only aggregate counts; no
row, identifier, token or Spotify content is selected. Run it through the tunnel
of section 7 with the session forced read-only:

```sh
railway run -s postgres -- sh -c 'PGOPTIONS="-c default_transaction_read_only=on" \
  psql -h 127.0.0.1 -p 55432 -v ON_ERROR_STOP=1 \
  -f apps/api/prisma/maintenance/preflight-drop-legacy-columns.sql'
```

The statement is the single `SELECT` of that file. Expected result:

- `latest_migration` is `20261212000000_terms_acceptance` and
  `unfinished_migrations` is `0`;
- the four `residual_*` columns are all `0`.

Anything else means: stop. If a residual count is above zero, the owner must
first investigate where the data came from (a release that still writes it, a
restored dump, a manual change). Do not assume it is safe to delete, and do not
run `apps/api/prisma/maintenance/scrub-spotify-content.sql` until that origin is
understood and deleting it has been decided; then run the preflight again. Do not rely on an earlier cleanup check: the state is
whatever this query returns now. Keep the remaining columns (`users`,
`users_with_credentials`, `users_with_terms`, `playlists`, `songs`,
`seed_usages`, `seed_uses`, `artist_mixes`, `genre_mixes`) to compare after the
deploy; they must be identical, since nobody writes between the preflight and the
switch (authorized accounts are the only writers).

**Sequence**

1. Take the backup of section 7 under the policy of section 23.7. It is the only
   way back for the dropped columns, which are empty by the preflight; take it
   anyway because the migration is not reversible.
2. Run the preflight above.
3. Confirm that the active `api` deployment contains `f06207f`.
4. Merge. Railway runs `prisma migrate deploy` as the pre-deploy command while
   the previous `api` serves, and switches after `/api/health` answers. The
   `ALTER TABLE` takes a short exclusive lock on `playlists` and `seed_usages`;
   in-flight queries finish first.
5. Confirm that the active `api` deployment is the merge commit.
6. Run the postflight (read-only, same command as the preflight with
   `postflight-drop-legacy-columns.sql`). Expected: `legacy_columns_present` is
   `0` (checked in `information_schema`), `drop_migration_applied` is `true`,
   `latest_migration` is `20261213000000_drop_legacy_spotify_content_columns`,
   `unfinished_migrations` is `0`, and every total equals the preflight's. It
   never reads a dropped column, so it keeps working afterwards.
7. With an authorized account, open Library, one preview and Stats.
8. Dispose of the dump within 5 days (section 23.7).

| Failure | State | Action |
|---|---|---|
| The precondition finds residual data | Nothing changed; the previous API serves. Later deploys stop with `P3009` | Run the scrub script, then `prisma migrate resolve --rolled-back 20261213000000_drop_legacy_spotify_content_columns` through the tunnel (see section 22.3) and redeploy |
| The migration succeeds, the new API does not start | The previous API still serves the migrated database | Fix forward |

**Rollback limits.** Two independent limits apply. The credential encryption of
Spec 03 (section 23.6) still forbids rolling `api` back to a deployment that
predates token encryption once a row has been re-encrypted; dropping the columns
neither lifts nor changes it. Separately, the drop forbids rolling back to a
release older than `f06207f`; encryption does not affect that. A rollback target
must satisfy both. The columns cannot be brought back by a down migration and
their content, if any, only from a dump. Rolling `api` back to a release older
than `f06207f` is not possible (section 22.4). A database restored from a dump
taken before this migration has the columns again, and the pre-deploy refuses to
drop them while they hold content: run the scrub script first, and the
quarantine script of section 23.7.

### 22.6 Original creation reset

Migration `20261215000000_original_creation_persistence` is applied by
`prisma migrate deploy` in the API pre-deploy. Prisma sends the whole file in
one simple Query. PostgreSQL runs every statement in that message as one
implicit transaction and rolls the message back if any statement fails. The
file does not contain `BEGIN` or `COMMIT`. An explicit `BEGIN` would be worse:
a failure would leave the session inside an aborted transaction, because
execution stops before a later `ROLLBACK`. The statements are a `DELETE` of
every local playlist row, drops of `status`, `tracksPerSeed` and the
`PlaylistStatus` enum, the availability columns, and `playlist_covers` with
`ON DELETE CASCADE`. All of those can run inside a transaction. The migration
does not call Spotify. It does not read or write users, tokens, terms
acceptance, usage stats or seed usage. Playlists already in the Spotify account
stay there. There is no backfill.

If a statement fails, no playlist row and no column change is kept. Prisma
records the migration as failed, and the next deploy stops with `P3009` until
`prisma migrate resolve --rolled-back 20261215000000_original_creation_persistence`
runs through the tunnel. The previous API keeps serving. Fix the migration and
redeploy. Do not resolve it as applied.

The API that is running when the migration starts cannot serve the new schema.
After the migration has been applied, redeploying that older API is not a
rollback. Fix forward. A normal backup can still hold the deleted rows until
it expires (section 23.7). Do not restore a backup only to recover them.

Railway and the web host deploy the same commit through separate workflows, so
they are not one switch. Merge only a commit that contains the migration, the
API and the web together. Expect a short window:

| What is live | What happens |
|---|---|
| Previous web, new API | Library still calls routes the new API no longer has |
| New web, previous API | Library calls routes the previous API does not have |
| Previous API, new schema | Playlist queries fail. Not a valid state to leave in place |

Confirm `/api/health` and `prisma migrate status` before treating the new web
as ready. After this release, Library is empty until the next save. Stats and
the account remain. The account is asked to accept the new Terms of Use.

## 23. Spotify OAuth lifecycle and security

### 23.1 What is stored and how an account moves between states

| Field (`users`) | Meaning |
|---|---|
| `accessToken`, `refreshToken` | AES-256-GCM ciphertext (`v1.<keyId>.<nonce>.<ciphertext>.<tag>`), bound to the Spotify id and the field. `NULL` when the account needs to reconnect |
| `authorizedAt`, `authorizedClientId` | When and for which Spotify application the grant was issued. Used only to label a rejection in the logs (`cause`); nothing is decided from them |
| `credentialsCheckedAt` | Last time Spotify accepted the refresh token (periodic check or normal use) |
| `refreshStartedAt` | Cross-instance lease held while a refresh is in flight. A stale non-null value means a previous refresh ended with an unknown outcome |
| `credentialsRejectedAt` | When Spotify last rejected the refresh token, or when a restore quarantined the account |
| `displayName`, `imageUrl` | Written at every sign-in. A rejected refresh erases them in the same statement as the tokens, storing `—` and `NULL`; the API reads `—` as no name. A restore quarantine does not erase them |

Melofuse requests no email address and no `user-read-private` scope; it reads
only the profile id, display name and image. The authorize URL does not force
Spotify's consent screen: Spotify shows it by itself when the app is not yet
authorized or asks for a scope the user has not granted, and a returning user is
signed in without it. Forcing it was only needed to restart a grant's age for a
revocation inference that no longer exists.

| Situation | What Melofuse does |
|---|---|
| Spotify answers `invalid_grant` to a refresh (any grant age, any client id, any lease state) | **Reauthorization required**: the stored tokens, display name and image are removed and the user is asked to reconnect; signing in restores name and image on the same account. **The account, Library and Stats are kept.** This is not a confirmed revocation and is not logged or described as one. The log line carries a diagnostic `cause` (`unexplained`, `near_assumed_expiry`, `other_client`, `unknown_grant_age`, `earlier_refresh_outcome_unknown`) |
| `invalid_client` (wrong `SPOTIFY_CLIENT_SECRET` or client id) | Operational error, logged; nothing is discarded |
| Network error, timeout, 429, 5xx, a response without a usable body, 401/403 from an API call | Transient: nothing is discarded. 401/403 on an API call is never read as revocation |
| Ciphertext cannot be decrypted (wrong key, tampering) | Treated as "reconnect" for that request; the row is not modified or deleted, and the periodic check does not call Spotify for it |
| The user chooses Disconnect Spotify | Immediate account deletion (section 23.5) |

**Why nothing is deleted automatically.** Spotify answers `invalid_grant` alike
for a refresh token the user revoked, one that expired, one that a later grant
replaced, one that a refresh whose reply was lost rotated away, and one issued
to a different Spotify application (a changed `SPOTIFY_CLIENT_ID`). Melofuse
cannot tell them apart, and the earlier heuristic (grant younger than 150 days,
same client id, no interrupted refresh, then deletion after 3 days) did not
prove a revocation: the 150 days came from an assumed 180-day refresh token
lifetime that is not documented by Spotify and that the dashboard does not
expose, grants of unknown age and replaced tokens fall outside it, and the
two-rejections-per-day circuit breaker only limited the blast radius. It was
removed together with the 3-day grace period; nothing irreversible depends on an
ambiguous answer any more.

**What this means for the five-day requirement.** Melofuse can guarantee the
five-day maximum for dumps (section 23.7) and immediate deletion when the user
asks for it. A revocation or unlink request that is reported and verified is
handled by deleting the account within that period (section 18). It cannot
guarantee that data is deleted within any period after an unreported revocation,
because Spotify does not signal revocation unambiguously. After such a
revocation Melofuse stops using the tokens (they are removed, with the display
name and image, at the next use or daily check) and keeps the Melofuse account,
including `spotifyId`, publication ids and links, and seed ids and names, until
the user deletes it or asks for it. That gap stays open: revocation compliance is
not achieved. The privacy policy says what is removed and what stays.

**Detection.** Rejection is found when the user returns, or by the daily
validation pass, which asks Spotify to refresh every account whose last check is
older than 24 hours (batches of 25, sequential, paused on a 429).

### 23.2 Encryption key

Generate and store the key outside the repository:

```sh
openssl rand -base64 32
```

Keep a copy in the password manager. Losing it does not lose data other than the
tokens: every user is asked to reconnect.

**Rotation:**

1. Generate a new key.
2. In Railway set `SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY` to the current value
   and `SPOTIFY_TOKEN_ENCRYPTION_KEY` to the new one (one variable change, one
   redeploy).
3. The maintenance job re-encrypts rows still under the previous key (batches of
   25, hourly).
4. Verify that the log event `spotify.credentials.reencrypted` reports
   `"reencrypted":0` and `"unreadable":0`, and that every row shares one key id:

   ```sql
   SELECT substring("refreshToken" FROM '^v1\.[^.]+\.') AS key_prefix, count(*)
   FROM users WHERE "refreshToken" IS NOT NULL GROUP BY 1;
   ```

   One row must come back. `unreadable` above zero means the previous key was
   wrong; restore it before going on.
5. Remove `SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY`.

### 23.3 Legacy plaintext tokens (compatibility removed)

Rows written before encryption held bare tokens. Production was verified clean
by the owner on 2026-12-11 (`total = 1`, `needs_reconnect = 0`, `encrypted = 1`,
`plaintext = 0`, `half_cleared = 0`, `with_email = 0`), and the release of
section 24 removed the compatibility: `TokenCipher.decrypt` accepts only the
`v1.<key id>.<nonce>.<ciphertext>.<tag>` format. Any other value, a bare token
included, raises `CredentialsUnreadableError`, which is handled like a wrong key:
the request is answered as "reconnect", the periodic check skips Spotify for that
row, `reencryptOutdated` counts it as `unreadable` and leaves it untouched, and
**nothing is deleted**. Authenticated encryption, the key rotation of section 23.2
and the compare-and-set refresh coordination of section 23.4 are unchanged.

Aggregate check (counts only, no token or email is selected), still useful after
restoring a dump:

```sql
SELECT count(*) AS total,
       count(*) FILTER (WHERE "refreshToken" IS NULL) AS needs_reconnect,
       count(*) FILTER (WHERE "refreshToken" LIKE 'v1.%') AS encrypted,
       count(*) FILTER (
         WHERE ("refreshToken" IS NOT NULL AND "refreshToken" NOT LIKE 'v1.%')
            OR ("accessToken" IS NOT NULL AND "accessToken" NOT LIKE 'v1.%')
       ) AS plaintext,
       count(*) FILTER (
         WHERE ("accessToken" IS NULL) <> ("refreshToken" IS NULL)
       ) AS half_cleared,
       count(*) FILTER (WHERE "email" IS NOT NULL) AS with_email
FROM users;
```

`plaintext` above `0` now means "these accounts must reconnect", not "readable":
a database restored from a pre-deploy dump brings plaintext back, and the
quarantine script (section 23.7) removes every restored credential.

### 23.4 Concurrency

A refresh is single-flight per account in-process and across instances: the
instance that takes the `refreshStartedAt` lease refreshes; the others wait and
read the result. Spotify may return a new refresh token; the write is a
compare-and-set on the stored refresh-token ciphertext (`updateMany`), so:

- a deleted account is never recreated by a late refresh;
- a reconnection that replaced the credentials is never overwritten by a refresh
  or a rejection that started before it;
- if the new refresh token cannot be persisted after Spotify issued it, the
  lease is left stale on purpose: the next rejection is then classified as
  "reauthorization required", never as revocation.

### 23.5 Disconnection, sessions and cache cleanup

Disconnect = account deletion (section 18), always on the user's explicit
confirmation. The web app reports success only when `DELETE /api/account`
answers 200. A `401` (missing or expired session) proves nothing about the data,
so the dialog says the deletion could not be confirmed and offers to sign in
again; cancelling it re-reads the session and returns to Guest mode without
claiming a deletion. Playlists already saved in Spotify are never touched.

Sessions are stateless 7-day JWTs, and every authenticated request loads the user
row. Deleting the row therefore ends every session of that account at once, and
signing in again creates a new row with a new random id, so an old cookie never
matches the new account. Logging out only clears the browser cookie; a copied
cookie stays signature-valid until it expires or the account is deleted. That is
acceptable here (HttpOnly, Secure, host-only cookie; no server-side session
store to operate); the emergency measure is rotating `JWT_SECRET`, which ends
every session.

Cache entries written for a user (previews, AI sessions, publish records,
Library songs and covers) are registered in a per-owner Redis set (48 h TTL, no
`KEYS`/`SCAN`) and deleted after the row is removed. The entries themselves live
at most 30 minutes. If Redis is unavailable at that moment the deletion still
succeeds, the remaining entries are unreachable (they are keyed by an id that no
session can present again) and expire by TTL. A request in flight during the
deletion cannot recreate the account or its credentials (writes are
compare-and-set `updateMany`, never upserts, and rows reference the user), and
at worst leaves cache entries with the same bounded lifetime.

### 23.6 Deployment sequence, verification and rollback limits

Required variables (Railway, `api`):

| Variable | Value |
|---|---|
| `SPOTIFY_TOKEN_ENCRYPTION_KEY` | New, required, sealed: `openssl rand -base64 32`. Without it the new API refuses to start |
| `SPOTIFY_TOKEN_ENCRYPTION_PREVIOUS_KEY` | Only during a rotation (section 23.2); absent otherwise |
| `SPOTIFY_SCOPES` | Set by the IaC to the scopes without `user-read-email user-read-private`. A variable of the same name set by hand in the dashboard would override it: confirm with `railway variables -s api` that there is none (read-only) before merging |

Existing grants keep the scopes they were issued with until the user signs in
again, which is harmless. No other variable changes.

**What each moment of the transition does**

| Moment | State | Effect |
|---|---|---|
| Pre-deploy migration, previous `api` serving | Two nullable-token columns and five new columns; `email` set to `NULL` | Additive. The previous release ignores the new columns, reads `email` as empty and still finds a token in every row, so it keeps working |
| New release starting | Fails closed without a valid key; the previous release keeps serving | No credential is touched. The maintenance job first runs 5 minutes after boot, longer than the 120 s health check, so a release that never receives traffic never rewrites credentials |
| Traffic switch | The new release writes ciphertext at the next sign-in or token rotation. Railway stops the previous release right after the switch (`api` has no overlap or draining configured) | The only requests that can still meet ciphertext in the previous release are ones already in flight at that instant. That release sends it to Spotify, which refuses it; the request fails as "reauthorization required". It deletes nothing, discards nothing and persists nothing on that path (verified in the previous `SpotifyTokenService`: it only throws). It can write a plaintext token or an email at sign-in, which the steps below clean up |
| Re-encryption | 25 rows per hourly run, one compare-and-set `UPDATE` per row (both tokens in one statement) | Idempotent and safe to interrupt; a token rotated at the same moment wins and is encrypted by the rotation. A row that cannot be read is counted, left as is and never deleted |
| Wrong or lost key later | Rows become unreadable | Treated as "reconnect" per request; the periodic check skips Spotify for them; nothing is deleted. Restore the previous key, or users sign in again |

This bounds, but does not make impossible, the previous release reading
ciphertext: a hard guarantee would need a two-release rollout (release A reads
both formats and writes plaintext; release B enables encrypted writes), at the
cost of one more deploy. The single-release path was chosen because the exposure
is limited to in-flight requests at the cutover and cannot lose data.

**Sequence**

1. Generate the key (section 23.2), keep a copy in the password manager and set
   it sealed on `api` in Railway **before** merging. Confirm `SPOTIFY_SCOPES` is
   not overridden by hand.
2. Take the backup of section 7 under the policy of section 23.7.
3. Merge. The pre-deploy runs `20261211000000_spotify_oauth_lifecycle` while the
   previous API still serves.
4. After the switch, confirm in Railway that the `api` deployment is the merge
   commit and that the previous one is **removed**, not merely inactive. Do not
   run step 5 before that.
5. Wait for the first maintenance run (5 minutes after boot, then hourly) and run
   the aggregate check of section 23.3 through the tunnel. `with_email` must be
   `0`: if the previous API wrote an email during the cutover, run
   `UPDATE users SET email = NULL WHERE email IS NOT NULL;`. `plaintext` reaches
   `0` after enough hourly runs (25 rows each).
6. Sign in with the owner account: the account menu reads `Disconnect Spotify`
   and `GET /api/auth/me` has no `email` and no `reconnectRequired`.
7. Dispose of the pre-deploy dump within 5 days (section 23.7): it holds
   plaintext tokens and emails.
8. The plaintext compatibility was removed once the check was clean (section
   23.3).

| Failure | State | Action |
|---|---|---|
| The key is missing or malformed | The new API fails its start-up validation; the previous one serves | Fix the variable and redeploy |
| The migration fails | Nothing changed (single transaction); later deploys stop with `P3009` | Fix it, then `prisma migrate resolve --rolled-back 20261211000000_spotify_oauth_lifecycle` through the tunnel before redeploying |
| The new API does not start after the migration | The previous API serves the migrated database | Fix forward |
| Re-encryption stops halfway | Rows are a mix of plaintext and ciphertext | Only relevant for releases that still carried the compatibility; since section 24 a surviving plaintext row is `unreadable` and its owner reconnects |

**Rollback limits.** Do not roll `api` back to a deployment that predates token
encryption once a row has been re-encrypted: that release would send ciphertext
to Spotify as if it were a refresh token and every user would be refused until
they signed in again (nothing is deleted, but each sign-in writes plaintext
again). Fix forward, or remove the active `api` deployment (section 21.5).
Reverting the migration is never needed: it is additive, and the previous release
tolerates every new column. Changing or losing `SPOTIFY_TOKEN_ENCRYPTION_KEY`
without the previous key makes every stored token unreadable; users reconnect and
nothing else is lost.

**Profile erasure on rejection.** An erased profile is stored as `displayName`
`—` and a null `imageUrl`. The placeholder is there for rollback: a release that
predates the nameless profile requires a non-blank name, so it reads these
accounts, shows `—` and lets them sign in, which restores the real profile.
Rolling `api` back needs no SQL. While rolled back, new rejections keep name and
image, which the Privacy Policy does not describe: roll forward soon, then run the
minimization below again.

**Accounts rejected earlier** keep their name and image until minimized. Release
in this order; the minimization is part of the release, not a later cleanup:

1. Merge. CI success deploys `api` and the web independently, so either can finish
   first. The Privacy Policy says that earlier rejections can still hold name and
   image, so it stays accurate in between.
2. Wait until the `api` deployment is `SUCCESS` and the previous one has stopped:
   an old instance keeps name and image on the rejections it handles.
3. Run the dry run in the `api` service shell (section 4.6) and note `matching`.
4. Run it with `--confirm`.
5. Run the dry run again and expect `"matching":0`.

```bash
npm run account:minimize-rejected -w @melofuse/api
npm run account:minimize-rejected -w @melofuse/api -- --confirm
```

The first is a dry run: `{"mode":"dry-run","matching":4,"erased":0}`. With
`--confirm` it writes only `displayName` and `imageUrl`, of accounts that have
`credentialsRejectedAt` and no refresh token, in one statement that skips an
account reconnected in the meantime. It prints counts, never identifiers, and
running it again changes nothing. Expect `"remaining":0`; otherwise it exits with
status 1 and is run again. The accounts include those quarantined by a restore
and not reconnected since; they get name and image back at their next sign-in.


### 23.7 Backup security and retention

Dumps contain profile data and, before this release, plaintext tokens and emails.
Policy for every dump (section 7, section 22.2):

- written only to a directory with `chmod 700` on an encrypted disk, excluded
  from Time Machine and cloud sync (`tmutil addexclusion`);
- never in the repository, a chat or an issue;
- deleted within **5 days** of being taken, or as soon as the change it protects
  is verified, whichever comes first (`rm -P` is not meaningful on APFS; the
  encrypted disk is what protects the deleted file);
- a restore drill (section 7) uses disposable containers only and the drill
  database is dropped afterwards.

A restore into production is a deliberate recovery with its own procedure
(section 26.4), which applies the steps below itself and refuses backups that
predate the deletion ledger or are older than 5 days. Before the API serves
traffic again:

1. Rotate `JWT_SECRET` on `api`. A restored row keeps its old id, so a
   still-valid session cookie of an account deleted after the dump would
   otherwise act on it again; the rotation ends every session (everyone signs in
   again).
2. Run the quarantine script, so credentials restored from the dump are never
   used:

   ```sh
   railway run -s postgres -- sh -c 'psql -h 127.0.0.1 -p 55432 -v ON_ERROR_STOP=1 \
     -f apps/api/prisma/maintenance/quarantine-restored-accounts.sql'
   ```

Every account then has no credentials and must reconnect. The restore script of
section 26.4 runs the quarantine inside its transaction and, before it, deletes
every restored account whose internal id is in the deletion ledger, so an account
deleted after the backup does not come back. Spotify playlists are not touched.
Without a ledger that covers the backup (section 26.8) no personal data is
restored.

## 24. Terms of Use acceptance and legal documents

Public pages, in the three UI languages: `/terms` (Terms of Use), `/privacy`
(Privacy Policy). Both are static content in `apps/web/src/pages/` and are linked
from the footer and the landing page without any session. The footer also states
that Melofuse is not affiliated with, sponsored by or endorsed by Spotify.

### 24.1 Persistence model

| Where | What | Lifetime |
|---|---|---|
| `users.termsVersion`, `users.termsAcceptedAt` (nullable, added by `20261212000000_terms_acceptance`) | Version of the agreement the account accepted and when | With the account: removed by account deletion (the row is deleted); not otherwise expired |
| `melofuse_terms` cookie (HttpOnly, Secure, `SameSite=Lax`, no `Max-Age`) | A JWT signed with a key derived from `JWT_SECRET` (`HMAC(JWT_SECRET, "melofuse:terms-acceptance")`), holding only the accepted version and its issue time. It is not a session: the session guard rejects it, and a session token does not verify as one | Browser session, and 24 hours at most. Set by `POST /api/terms/accept` when there is no session; read by the sign-in callback, which copies it onto the account and clears it |

The agreement version is `TERMS_VERSION` in `packages/contracts/src/index.ts`.
There is no consent platform, no per-purpose consent and no marketing consent:
Melofuse has no marketing communications, and acceptance of the agreement is the
only thing recorded. The Privacy Policy is presented before acceptance and
acknowledged in the same checkbox; it is a notice, not a contract, so only the
Terms version is stored.

### 24.2 Enforcement

- `TermsAcceptanceGuard` is a global guard registered after
  `SpotifyAccessGuard`: the access tier (allowlist, section 21) is decided first
  and the two stay independent. A caller outside the tier gets
  `SPOTIFY_ACCESS_RESTRICTED` whether or not it accepted.
- Every route requires acceptance unless it is marked `@TermsExempt()`: health,
  the whole `auth` controller (sign-in, callback, session read, sign-out),
  `DELETE /api/account`, `DELETE /api/stats` (usage reset) and
  `POST /api/terms/accept`. A route added later is protected by default.
- A caller with a session is checked against `users.termsVersion`; an anonymous
  caller against the `melofuse_terms` cookie. Anonymous access to the catalog is
  still blocked by section 21 while `GUEST_SPOTIFY_ACCESS_ENABLED=false`; the
  cookie is what lets a future Guest Mode ask for acceptance without a new
  mechanism.
- A mismatch answers `403 TERMS_ACCEPTANCE_REQUIRED` with the current version;
  `POST /api/terms/accept` answers `409 TERMS_VERSION_MISMATCH` if the body names
  any other version. The web app re-reads the session on the first and shows the
  acceptance screen.
- The sign-in callback refuses to **create** an account without acceptance
  (`?auth_error=terms_required`, no row written). An existing account may sign
  in without accepting, so it can reach "Disconnect Spotify" (the account menu
  stays available on the acceptance screen). That is also how an account outside
  the allowlist, or one that has not accepted a new version, can still delete
  itself.
- Changing `TERMS_VERSION` asks every account to accept again at its next
  request. Edit the wording without changing it for corrections that do not
  change rights or obligations.

### 24.3 Deployment

- Migration `20261212000000_terms_acceptance` adds two nullable columns: additive,
  no data touched, no lock beyond a metadata change, compatible with the
  previous release (it ignores them and its inserts still succeed). Railway's
  pre-deploy runs it before the new version serves; it is exercised in CI by
  `terms-acceptance.integration.spec.ts` against PostgreSQL.
- Existing accounts have no record, so after the deploy each one sees the
  acceptance screen once. The release of section 23.3 (plaintext compatibility
  removed) ships together; its prerequisite was confirmed in production.
- Rollback: the previous release ignores the columns and routes; nothing needs
  reverting.

### 24.4 Claims in the legal pages that need an owner's check

These are statements about systems outside the repository. Re-verify them
whenever they could have changed, and before relying on the documents:

- Cloudflare Web Analytics is enabled for the zone and records page views and
  web-performance metrics only (the repository contains no beacon: it is a
  dashboard setting).
- Cloudflare and Railway keep their own request logs.
- Backups are the manual, encrypted `pg_dump` copies kept for at most 5 days
  (sections 7 and 23.7).
- Redis has no persistence (section 6), so cache entries are never on disk.
- OpenAI is the configured model provider, with `store=false` requests
  (`docs/engineering/ai-data-handling.md`); no observability destination is
  configured in any environment.
- The contact address in the documents is read and answered.
- The documents name no governing law, court or company: add them only on advice.

## 25. Security incident response

Applies to actual or reasonably suspected incidents that affect Melofuse's
systems or data, including anything touching Spotify data or credentials. The
Spotify Developer Terms (updated December 8, 2026) set a **24-hour** deadline to
notify Spotify at `security@spotify.com`; the clock runs from when Melofuse
becomes aware of the actual or reasonably suspected incident, not from when it is
confirmed. Re-read the current terms for the exact scope when an incident
happens. Notify without undue delay and inside the deadline, then complete the
report later: a late complete notice is worse than a prompt partial one.

Melofuse is operated by one person, so the roles below are one role. This runbook
does not replace legal advice.

### 25.1 Prerequisites (state to confirm, not to assume)

None of these was verified from the repository; each is the owner's to confirm and
date here when done.

| Control | What to confirm | Status |
|---|---|---|
| Multi-factor authentication | Enabled on GitHub, Railway, Cloudflare, the Spotify Developer Dashboard, the email account behind them and the password manager | Not verified |
| Administrative access | Only the owner has Railway, Cloudflare, GitHub admin and Dashboard access; no shared accounts; no unused tokens or collaborators | Not verified |
| Encryption at rest | The Railway volume and the disk holding dumps (section 23.7) are encrypted | Not verified (provider setting) |
| Secrets inventory | Where each secret lives and how to rotate it (table 25.4) | Documented below |
| Contact | `security@spotify.com` and the owner's contact are at hand outside Railway | Written here |

### 25.2 Detect and classify

Signals: Railway alerts or log events, a user report to the privacy address,
Spotify contacting the owner, a provider incident notice, a leaked secret
reported by GitHub secret scanning, unexpected `spotify.credentials.unreadable`
or `spotify.authorization.rejected` volumes, unexplained deployments or variable
changes in Railway.

Classify within the first hour and record the time of awareness:

| Class | Examples | Spotify notice |
|---|---|---|
| Confirmed or suspected exposure of tokens, credentials, keys or user data (database, backup, logs, cache) | Leaked `SPOTIFY_TOKEN_ENCRYPTION_KEY`, `JWT_SECRET`, a dump, a database or Redis reachable from outside, a compromised admin account | **Yes, within 24 hours** |
| Unauthorized access or change to systems that handle Spotify data | Unknown deploy, changed variable, rogue collaborator | **Yes** if access to Spotify data or credentials cannot be ruled out |
| Provider incident at Railway, Cloudflare, Last.fm or the AI provider | Provider breach notice | Yes if Spotify data or Spotify credentials were in scope; otherwise record and monitor |
| Availability only, no data involved | Outage, rate limiting | No; follow the normal runbook |

When in doubt, treat it as suspected and notify.

### 25.3 Contain

Do the least destructive thing that stops the exposure first. Prefer reversible
steps; cloud changes follow the infrastructure rule of this project (verify the
account, project and environment first).

1. Stop new damage: remove the active `api` deployment (section 21.5) or set the
   access gates closed (`GUEST_SPOTIFY_ACCESS_ENABLED=false`,
   `SPOTIFY_ALLOWED_USER_IDS` empty) so nobody can use Spotify-backed features
   while the cause is open.
2. End sessions by rotating `JWT_SECRET` (everyone signs in again).
3. Cut the access path: revoke the leaked token or key, remove the unknown
   collaborator or deployment, close any public exposure (no public TCP proxy on
   PostgreSQL or Redis, section 7).
4. Do not delete accounts, rows or logs while investigating.

### 25.4 Rotate credentials and keys

| Secret | Effect and procedure |
|---|---|
| `JWT_SECRET` | Ends every session and every pending `melofuse_terms` cookie. Set a new value, redeploy |
| `SPOTIFY_TOKEN_ENCRYPTION_KEY` | Section 23.2 rotates it while keeping tokens readable. If the key itself leaked, rotate, then also have users reconnect: stored ciphertext was exposed together with the key, so the refresh tokens must be treated as compromised |
| Spotify client secret | Regenerate in the Spotify Developer Dashboard, update `SPOTIFY_CLIENT_SECRET`, redeploy. If refresh tokens may be exposed, running the quarantine script (section 23.7) makes every account reconnect, and the user can also remove Melofuse at spotify.com/account/apps |
| `AI_SERVICE_TOKEN`, `AI_PROVIDER_API_KEY`, Last.fm key, Soundiiz credentials, observability keys | Rotate at the provider, update the variable, redeploy `api` and `ai` |
| Database and Redis passwords | Railway database password reset, then redeploy dependents |
| GitHub, Railway, Cloudflare tokens and sessions | Revoke and recreate; review audit logs |

### 25.5 Preserve evidence

Keep what is needed to establish what happened and nothing more: the time of
awareness, Railway deployment and variable change history, relevant structured
log lines (they are content-free by design, section 11), provider notices and
screenshots of the audit logs. Do **not** copy Spotify Content, token values,
dumps or user data into tickets, chats or notes; refer to row counts, ids of
affected accounts' internal `users.id` and hashes. Store evidence on the
encrypted disk of section 23.7 and delete it with the other incident material
once the review is closed.

### 25.6 Database and backup exposure

- Database exposed: treat all stored refresh tokens as compromised if the
  encryption key was also exposed; otherwise they are ciphertext. Run the
  quarantine script (section 23.7) to force reconnection, rotate the keys of
  section 25.4 and the database password.
- Dump or backup exposed or lost: dumps hold profile data and encrypted tokens
  (plaintext ones only for pre-23 dumps). Securely delete the remaining copies
  (section 23.7), rotate the encryption key if the dump and key could have been
  exposed together, and count the accounts it covers for the notice.
- A restore is a deliberate recovery with the steps of section 26.4 (which include
  those of section 23.7).

### 25.7 Third-party incidents

Follow the provider's notice, rotate the credentials Melofuse holds for it,
check whether Spotify data or credentials were in scope (Railway and Cloudflare
see requests, IP addresses and stored data; the AI provider and the optional
observability destination never receive Spotify Content, section 19), and apply
the notification rules of 25.2.

### 25.8 Notify Spotify

Send from the owner's address to `security@spotify.com` without undue delay and
inside 24 hours of awareness. Do not wait for the investigation to finish. Do
not include credentials, tokens or Spotify Content. Template:

```
Subject: Security incident notification — Melofuse (Spotify app)

Hello,

I am notifying you of an actual / reasonably suspected security incident
affecting Melofuse, a Spotify-integrated application I operate.

- Application: Melofuse (melofuse.app), Spotify client id: <id>
- Time I became aware (UTC): <timestamp>
- Time of this notice (UTC): <timestamp>
- What happened (known facts only): <summary>
- Systems and data involved: <e.g. database, backups, logs, which categories>
- Spotify data or credentials possibly affected: <categories, approximate
  number of accounts, or "not yet known">
- Actions taken so far: <containment, rotation, access removed>
- Next steps and when I will update you: <plan and time>
- Contact: <name, email, phone>

I will send updates as the investigation continues.

Camila Sabino
```

Record the time sent and any reply. Notify affected users and authorities where
the law that applies requires it; that analysis needs legal advice and is outside
this runbook.

### 25.9 Recover, document, review

1. Remove the cause, restore service (section 12 deploy procedure) and reopen the
   access gates only when the exposure is closed.
2. Verify: sign in with the owner account, run the smoke tests of section 13,
   confirm the credential check of section 23.3 and that no unknown deployment,
   variable or collaborator remains.
3. Document: timeline, root cause, data and accounts affected, actions, what was
   sent to Spotify and when. Keep it in the private operations notes, not in the
   repository.
4. Review within a week: what detection missed, what to change (limits, alerts,
   rotation cadence, this runbook) and open the work items. Update the
   prerequisite table of 25.1 with the date of each control confirmed.

## 26. Account deletion ledger, backups and restores

A restored backup holds accounts that users deleted after it was taken. Melofuse
keeps a minimal deletion ledger in the same PostgreSQL database, and a restore
refuses to run unless that ledger can be checked against the backup.

This design deliberately favors privacy, transactional consistency and
operational simplicity over disaster recovery after losing the whole database
volume (section 26.8). There is no external ledger and no new secret or service.

### 26.1 Ledger model

| Object | Purpose |
|---|---|
| `account_deletions("userId" PK, "deletedAt")` | One marker per deleted account: the internal `users.id` and the deletion time (UTC, database clock). No Spotify id, email, name or other metadata. No foreign key to `users` |
| `deletion_ledger_coverage` | One row (`id = 1`): `"startedAt"` (when recording became effective) and a random `"lineageId"` that identifies this ledger |
| trigger `users_record_deletion` | `AFTER DELETE ON users FOR EACH ROW`: inserts the marker with `ON CONFLICT DO NOTHING`, in the deleting transaction |
| trigger `users_forbid_truncate` | `BEFORE TRUNCATE ON users`: raises, unless the session sets `melofuse.allow_users_truncate = 'on'` |

The marker is **pseudonymous personal data**, not anonymous data: it can be tied
back to a person through the internal id. Its purpose is to keep a deleted account
deleted: against a restore, and against a cache write by a request that was still
running (section 18).

Guarantees, all covered by `account-deletion-ledger.integration.spec.ts`:

- The marker and the deletion commit or roll back together; the trigger needs no
  application code, so `DeleteAccountUseCase`, a manual `DELETE FROM users` and the
  deploy-time previous API are all covered
  without duplicated writes.
- Repeated or concurrent deletion of one account yields exactly one marker.
- Cascades (playlists, seed usage, usage stats) behave as before.
- Re-registration creates a new internal id; the old marker never matches it.

Not covered, and therefore prohibited outside a controlled maintenance
procedure: `TRUNCATE users` (blocked by the guard above, but `melofuse.allow_users_truncate`
bypasses the ledger), `DROP TABLE users`, `ALTER TABLE users DISABLE TRIGGER`,
`SET session_replication_role = replica`, `DROP SCHEMA public` and restoring with
`pg_restore` by hand. A superuser can always bypass a trigger; the controls are
procedural.

### 26.2 Coverage activation and rollout

Migration `20261214000000_account_deletion_ledger` is additive and runs in
Railway's pre-deploy while the previous API serves. It first takes
`SHARE ROW EXCLUSIVE` on `users`, creates the objects and, last, writes the
coverage row. Consequences:

- A deletion that committed before the lock predates `startedAt`; a deletion that
  arrives during the migration (even from the previous API) waits for it and
  fires the trigger afterwards. No deletion can commit without a marker after
  `startedAt`. A migration finishing time alone is not used as proof.
- The previous API never reads these tables and its `DELETE` is recorded by the
  trigger. The new API only added the hourly purge (26.7).
- **Backups taken before `startedAt` are not eligible** for the restore script,
  which rejects them; there is no exception path. After rollout, take a fresh
  backup (26.3) and treat older dumps as disposable (section 23.7).

Rollout, owner side:

1. Take the usual safety dump before merging (section 7). It is not restorable
   with section 26.4.
2. Merge. Railway migrates, then switches traffic. Confirm in Railway that the
   active `api` deployment is the merge commit and the previous one is removed.
3. Verify coverage through the tunnel:

   ```sql
   SELECT "lineageId", "startedAt" FROM deletion_ledger_coverage;
   SELECT tgname, tgenabled FROM pg_trigger WHERE tgrelid = 'users'::regclass AND NOT tgisinternal;
   ```

   Expect one coverage row and `users_record_deletion` and `users_forbid_truncate`
   with `tgenabled = O`.
4. Take a fresh backup with the script (26.3) and check that its manifest lists
   the new migration. Only that backup is eligible for a restore.
5. Dispose of the safety dump within 5 days.

### 26.3 Backup and manifest

`apps/api/scripts/backup/backup-database.sh` (section 7 has the tunnel):

```sh
railway run -s postgres -- env PGHOST=127.0.0.1 PGPORT=55432 \
  apps/api/scripts/backup/backup-database.sh --output-dir "$HOME/Backups/melofuse"
```

It needs `psql`, `pg_dump` and `pg_restore` of major version 18 or newer (set
`PSQL`, `PG_DUMP` and `PG_RESTORE` to point at them) and Node 22. It reads the
database clock, the coverage row and the applied migrations in one query; refuses
if coverage is not active or a migration is unfinished; runs `pg_dump`
(custom format, `--no-owner`) into a `.partial` file; checks it with
`pg_restore --list`; renames it; and writes `<name>.manifest.json`. On any failure
nothing remains. Directory `0700`, files `0600`. The scripts do not encrypt
anything themselves: protection of the archive and manifest is the full-disk
encryption (FileVault) of section 23.7, plus exclusion from Time Machine and cloud
sync. Do not write them anywhere that is not on that encrypted volume, and delete
them within 5 days.

Manifest (format version 1, no personal data):

```json
{
  "formatVersion": 1,
  "backupStartedAt": "2026-12-14T12:00:00.123Z",
  "archive": { "fileName": "melofuse-20261214T120000Z.dump", "sha256": "<hex>", "bytes": 12345 },
  "schema": { "migrations": ["20260731211000_init", "…", "20261214000000_account_deletion_ledger"] },
  "coverage": { "lineageId": "<uuid>", "startedAt": "2026-12-14T09:00:00.000Z" }
}
```

`backupStartedAt` is the database clock read **before** `pg_dump` starts, so it can
only be earlier than the snapshot (conservative for both the age limit and the
coverage test). It is not parsed from `Archive created at`. The restore checks
the manifest against the archive (size and SHA-256) and, again inside the
transaction, against what the archive contains (migration list and coverage row).

### 26.4 Restore procedure

Restoring replaces the whole `public` schema with the backup's. Everything
written after the backup (new accounts, playlists, stats) is lost, like in any
restore. The script takes no shortcuts:

1. Stop every writer: remove the active `api` deployment (section 21.5), make sure
   nothing else uses the database, and close consoles and tunnels other than the
   one the script uses. The `ai` service does not touch the database.
2. Open the tunnel (section 7), then, from the repository root at the release that
   matches the backup (its migrations must be a prefix of that checkout's):

   ```sh
   railway run -s postgres -- env PGHOST=127.0.0.1 PGPORT=55432 \
     apps/api/scripts/backup/restore-database.sh \
       --archive "$HOME/Backups/melofuse/<name>.dump" \
       --manifest "$HOME/Backups/melofuse/<name>.manifest.json" \
       --target-database <database name> \
       --confirm-writers-stopped
   ```

   The database name is the `PGDATABASE` of the `postgres` service (Railway's
   default is `railway`); the script refuses if it differs from the connection.

   `--target-database` is required and must equal the connected database;
   `--confirm-writers-stopped` is an explicit statement, not a check.
3. On success the script prints what to do next. Then, **before the API serves
   traffic**:
   1. Rotate `JWT_SECRET` on `api` (section 8.3). A restored row keeps its old id,
      so a still-valid cookie of a restored account would act on it again;
      rotation ends every session.
   2. If the script lists pending migrations (the backup predates a later
      release), apply them through the tunnel and check the result:

      ```sh
      railway run -s postgres -- sh -c 'DATABASE_URL="postgresql://$PGUSER:$PGPASSWORD@127.0.0.1:55432/$PGDATABASE" \
        npm exec -w @melofuse/api -- prisma migrate deploy'
      ```
   3. Redeploy `api`, then run the checks of section 21.4.

What the script does, in order:

1. Refuses without `--archive`, `--manifest`, `--target-database` and
   `--confirm-writers-stopped`, or if `PGDATABASE` differs from the target.
2. Verifies the manifest (strict shape, UTC timestamps, unique sorted migrations),
   archive size and SHA-256, that coverage began no later than the backup, that
   the backup schema is a prefix of this checkout's migrations and includes the
   ledger migration.
3. Checks the live database read-only: right database, no other session
   connected, backup not older than 5 days and not dated in the future (database
   clock), live ledger tables, coverage row and an enabled `users_record_deletion`
   trigger exist, the ledger is readable, the ledger **lineage equals the
   backup's**, the live coverage began no later than the backup started, no
   migration is unfinished and the backup history is a prefix of the live history.
4. Runs `pg_restore` **to a private file**, never into a pipe, and requires exit
   status 0 and the completion footer before anything else happens.
5. Opens one transaction (`psql --single-transaction`, `ON_ERROR_STOP`): locks
   `users`, `account_deletions` and the coverage table in `ACCESS EXCLUSIVE` mode
   (so no deletion can slip in between the live ledger copy and the restore),
   repeats the live checks under the lock, copies the live ledger and coverage to
   temporary tables, drops and recreates `public`, replays the SQL, verifies that
   the restored migrations and coverage match the manifest and the live lineage,
   merges the preserved live ledger into the restored one, deletes every restored
   user whose internal id is in the merged ledger (cascading), runs
   `quarantine-restored-accounts.sql`, and verifies that no user matches a marker,
   every live marker survived, no credential remains and the deletion trigger is
   enabled. It commits only if all of that succeeded.
6. Deletes its temporary files (a `0700` directory from `mktemp -d` under
   `TMPDIR`, holding the SQL of the whole backup in plaintext, so `TMPDIR` must be
   on the encrypted volume; the default `/tmp` of macOS is) as soon as the
   transaction ends, and again on exit. It runs a final read-only check after the
   commit; if that check fails it exits with status 2 and says **not** to start the
   API.

Matching uses the internal id only. A person who deleted and later signed up again
has a new id: that account is kept, and the old marker stays.

After a successful restore, run the minimization of section 23.6 as soon as `api`
is up again: a dump can hold names and images that had been erased since, and the
quarantine does not erase them.

### 26.5 Failure handling

The script never drops or recreates the database, never starts the API and never
changes secrets. Every refusal before step 5, and any failure inside it, leaves the
database as it was (PostgreSQL rolls the DDL back too); the message ends with "The
database was not modified".

| Failure | State | Action |
|---|---|---|
| Manifest, checksum, age, coverage or schema refused | Unmodified | Use a newer eligible backup, or the matching release checkout. Do not edit the manifest |
| Live ledger missing, unreadable or its trigger disabled; lineage differs | Unmodified | Stop. Do not restore personal data. The owner decides how to recover (26.8); nothing in this runbook authorizes working around it |
| Other sessions connected | Unmodified | Find and stop them, then retry |
| `pg_restore` fails or its SQL is incomplete | Unmodified | Check the client version (≥ 18) and the archive, then retry |
| Transaction fails (lock timeout after 15 s, SQL error, mismatch) | Rolled back | Read the message; retry once the cause is fixed |
| Exit status 2 | Committed but unverified | Keep the API stopped and inspect `account_deletions` against `users` |

Keep the API stopped on any non-zero exit.

### 26.6 Manual account deletion

Use the command of section 18, which also purges the cache. Only if it cannot run
(for example `api` is down during an incident), and after the same verification,
delete with a plain statement through the tunnel; the trigger records the marker
and the cache entries expire on their own:

```sql
DELETE FROM users WHERE id = '<internal id>';
```

Never `TRUNCATE`, drop or disable anything listed in 26.1. External revocation
is unchanged: deleting an account (by the user or by hand) never removes Melofuse
from the user's authorized apps at Spotify, and Melofuse cannot do it for them
(section 18, section 23.5).

### 26.7 Retention and cleanup

| Copy | Retention | Where it is enforced |
|---|---|---|
| Active ledger markers | 7 days | The hourly maintenance job (first run 5 minutes after boot) deletes `"deletedAt" < clock - 7 days` with the database clock, the one that stamps them |
| Backups and manifests, and what they contain | 5 days | Owner procedure, section 23.7; the restore script refuses older backups |
| Restore temporary files | The restore itself | The script removes them when the transaction ends |

The purge can never invalidate an eligible backup: a marker an eligible backup
needs belongs to an account deleted **after** the backup, so it is younger than
5 days at any allowed restore, and the 2-day margin absorbs clock differences and
a slow operator. A test pins `retention > restore age limit`; if you change either
number, change both and the Privacy Policy. Markers stamped in the future (clock
inconsistency) are kept until the clock catches up. Restores run with the API
stopped, so the purge cannot run during one, and a restore merges the backup's own
markers, so an older one expired live still counts. Repeated restores are safe: the
second run finds the same state.

No other automatic account deletion exists or is introduced.

### 26.8 Limitations

- **Losing the whole database volume prevents a guaranteed restore of personal
  data.** The ledger lives in the same database as the data it protects. If the
  live ledger is gone, a fresh database has a new coverage record that began after
  every backup, so the script refuses; there is deliberately no external mirror.
  Recovery then needs a decision by the owner (for example restoring nothing, or
  an explicit manual exception outside this runbook, with the Privacy Policy in
  mind).
- A restore still loses everything written after the backup and every user must
  reconnect Spotify.
- Spotify revocation stays as documented in sections 18 and 23.5: Melofuse cannot
  remove itself from a user's authorized apps.
- Backups hold personal data for up to 5 days and are not rewritten (Privacy Policy).
- The restore script does not run against a database whose schema is not `public`.
- A readable ledger is necessary, not sufficient. The script checks that the
  ledger, its coverage record, its lineage and its trigger exist and are
  consistent; it cannot prove that no marker was deleted or altered by an
  administrator, or lost by partial corruption, while the trigger was bypassed or
  disabled. A superuser can always bypass the trigger, and the integrity of the
  ledger relies on the procedural controls of section 26.1.

### 26.9 Local restore drill

Never against production. `apps/api/scripts/backup/restore-drill.sh` runs the
real scripts against a disposable PostgreSQL 18 container on port 55433 (the
production tunnel uses 55432) with synthetic rows only, checks every outcome and
removes the container and its temporary files on exit. From the repository root,
with PostgreSQL 18 client tools first on `PATH` (or `PSQL`, `PG_DUMP` and
`PG_RESTORE` set):

```sh
apps/api/scripts/backup/restore-drill.sh
```

The manual equivalent, step by step:

```sh
docker run --rm -d --name melofuse-drill -e POSTGRES_PASSWORD=drill -p 127.0.0.1:55433:5432 postgres:18-alpine
export PGHOST=127.0.0.1 PGPORT=55433 PGUSER=postgres PGPASSWORD=drill PGDATABASE=postgres
DATABASE_URL="postgresql://postgres:drill@127.0.0.1:55433/postgres" npm run prisma:deploy -w @melofuse/api
# insert a few synthetic users, then:
apps/api/scripts/backup/backup-database.sh --output-dir "$(mktemp -d)"
# delete one user with plain SQL, then restore with the files the script printed:
apps/api/scripts/backup/restore-database.sh --archive … --manifest … --target-database postgres --confirm-writers-stopped
unset PGPASSWORD; docker rm -f melofuse-drill
```

Expect the deleted user to stay deleted, the other users to have no credentials
and `account_deletions` to hold the marker. Verified result (2026-12-12): the script passed end to end (`DRILL PASSED`) with
PostgreSQL 18 client tools and server, including the real `pg_restore` completion
footer, rollback of a restore that fails inside the transaction, and cleanup of the
container and temporary files. It ran against a disposable container as a
superuser, so it does **not** verify the Railway-specific assumptions that remain
open: privileges for `DROP SCHEMA public` on Railway's `postgres` role, absence of
foreign sessions on the Railway database, and `psql` on the CI runner. Run the
restore of section 26.4 for the first time only as a deliberate recovery or with a
disposable copy, and expect to adjust if one of those assumptions fails (the script
fails safe, leaving the database unmodified).

The automated suites
(`account-deletion-ledger.integration.spec.ts`, `backup-restore.integration.spec.ts`,
`backup-manifest.spec.ts`) run the same scripts with `pg_dump`/`pg_restore` replaced
by stubs; this drill is what exercises the real client tools.

## 27. Previous domain: `blendifymusic.com`

Before the rename to Melofuse the product was served at
`https://blendifymusic.com`. The domain is kept only to redirect visitors and
search engines to `https://melofuse.app`. It serves no application and no API.

### 27.1 What must stay

| Piece | State |
|---|---|
| Registration and Cloudflare zone `blendifymusic.com` | Kept |
| DNS record for the apex | **Proxied.** A Redirect Rule only runs on traffic that reaches Cloudflare, so the apex needs a proxied record even though no origin answers. A placeholder `AAAA` `@` `100::`, proxied, is enough |
| `TXT` `@` `google-site-verification=…` | Kept. It holds the Search Console verification that the Change of Address depends on (section 29) |
| Redirect Rule | `(http.host eq "blendifymusic.com")` → dynamic `concat("https://melofuse.app", http.request.uri.path)`, `302`, preserve query string off |
| Email Routing records (MX, SPF) | Kept |

The query string is not forwarded, so no OAuth or token parameter crosses
domains. The rule was created as a `302` for the cutover; section 27.3 makes it
a permanent `301`.

A Worker custom domain owns the DNS record of its hostname. Deleting the Worker,
or detaching the domain, deletes that record and stops the redirect. If the apex
is attached to a Worker that is being retired, detach it and create the
placeholder record first, and delete the Worker only after the check below
passes.

### 27.2 Verification

```sh
for url in \
  http://blendifymusic.com/ https://blendifymusic.com/ \
  http://blendifymusic.com/terms https://blendifymusic.com/terms \
  'https://blendifymusic.com/privacy?x=1'; do
  printf '%s  ' "$url"
  curl -sS -o /dev/null -w '%{http_code} %{redirect_url}  ' "$url"
  curl -sS -o /dev/null -L -w 'hops=%{num_redirects} final=%{http_code}\n' "$url"
done
```

Every line must show the rule's status, the same path on
`https://melofuse.app` without the query string, `hops=1` and `final=200`. Plain
HTTP goes to the final HTTPS URL directly, with no intermediate hop.

### 27.3 Switching the redirect from 302 to 301

Google requires a `301` on the old homepage before it accepts a Change of
Address (section 29). The switch changes one field of the existing rule.

1. Cloudflare → zone `blendifymusic.com` → **Rules** → **Redirect Rules** →
   edit the existing rule.
2. Change **Status code** from `302` to `301`. Leave the match expression, the
   target expression and "Preserve query string" (off) as they are.
3. **Deploy**, then run the check in section 27.2 and expect `301` on every
   line.

Do not add a second rule, and do not point any path at a different target: the
public URLs of both sites are the same three paths.

Setting the field back to `302` changes what Cloudflare answers, but browsers
that already received the `301` keep following it from their cache.

## 28. Rename to Melofuse

The product was renamed from Blendify to Melofuse on 16 December 2026. Melofuse
was built as a new set of resources next to Blendify and validated before the
cutover. No data was migrated: the new database and Redis started empty, and
every account signed in again and accepted the Terms.

### 28.1 Current resources

| Piece | Resource |
|---|---|
| Repository | `camilasabino/melofuse` |
| Web | Worker `melofuse-web`, custom domain `melofuse.app` (section 3) |
| API, AI, PostgreSQL, Redis | Railway project `melofuse` (section 4) |
| Deploys | GitHub Actions, gated by `MELOFUSE_*_DEPLOY_ENABLED` (sections 3.1 and 4.10) |
| Spotify | Application `Melofuse` (section 10) |
| Previous domain | Redirect to `melofuse.app` (section 27) |

### 28.2 Retired Blendify infrastructure

The previous infrastructure was retired on 16 December 2026.

| Resource | Outcome |
|---|---|
| Railway project `blendify` (services, databases, volumes, backup) | Deleted |
| GitHub variables `RAILWAY_*`, secrets `RAILWAY_TOKEN` and `CLOUDFLARE_API_TOKEN`, environment `Blendify / production` | Deleted |
| `api.blendifymusic.com` and its `_railway-verify` record | Removed from DNS |
| Worker `blendify-web` | Deleted, after the apex was moved to the placeholder record of section 27.1 |
| Blendify Spotify application | Deleted by the owner. Playlists saved in Spotify are not affected |

There is no rollback to Blendify. Problems in production are fixed forward or
rolled back within Melofuse (sections 15 and 4.10).

### 28.3 Remaining references to the old name

These are intentional and are not renamed:

- Applied Prisma migrations, including the database setting
  `blendify.allow_users_truncate` that a later migration renames, and the
  integration test that asserts the old setting no longer works. Editing an
  applied migration changes its checksum.
- Versioned AI prompts and their hashes under `apps/ai/app/prompts/`.
- `.blendify/` in `.gitignore`, `.cursorignore` and `.claude/settings.json`,
  which keeps the runtime directory of an old checkout ignored and unreadable
  to agents.
- This section and section 27.

### 28.4 Switching the Spotify application

A deployment moves to another Spotify application by replacing one client ID
and client secret pair. No code, migration or other variable changes.

Where the pair is configured:

| Place | Action |
|---|---|
| Railway, project `melofuse`, environment `production`, service `api`: `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Replace both |
| Local development: `apps/api/.env` of every checkout or worktree that runs the API (the API falls back to a root `.env`; the benchmark harness reads the same file) | Replace both |
| `.railway/railway.ts` | None: both are `preserve()`, and `SPOTIFY_REDIRECT_URI` and `SPOTIFY_SCOPES` do not change |
| Web build, service `ai`, GitHub Actions | None: they hold neither value |

What is tied to the previous application:

- Stored access and refresh tokens. A refresh with the new credentials is
  answered with `invalid_grant` and discards them (section 23.1), but a stored
  access token is used until it expires without comparing
  `authorizedClientId`. Switching with accounts still connected would keep
  calling Spotify as the previous application for up to an hour.
- Sessions. They last while the user row exists, whichever application issued
  the tokens. Disconnecting before the switch ends both at once, without
  rotating `JWT_SECRET`.
- The Client Credentials token and the 429 cooldown live in process memory and
  end with the redeploy. Nothing in Redis is keyed by application.
- `SPOTIFY_ALLOWED_USER_IDS` holds Spotify user IDs, which do not depend on the
  application. It does not change. User Management in the Dashboard is per
  application and has to be filled in on the new one.

Procedure:

1. **[owner]** On the new application confirm every field of section 10: Web
   API, both Redirect URIs exactly as written, and every account that will sign
   in under User Management.
2. **[owner]** On `melofuse.app`, with each connected account choose
   **Disconnect Spotify**. This deletes the Melofuse account with its Library
   and Stats (section 18) and ends its sessions on every device. Playlists saved
   in Spotify are not touched. Do not sign in again before step 4 passes.
3. **[owner]** Railway, `api` → Variables: enter both new values, review that
   the staged changes are those two variables and nothing else, and deploy them
   **together**. One value without the other is answered with `invalid_client`.
   If Railway reports the resulting deployment as `SKIPPED`, the previous values
   are still live: stop and resolve that first.
4. Once the deployment is `SUCCESS`, verify without credentials and without
   calling Spotify:

   ```sh
   API=https://api.melofuse.app
   curl -s "$API/api/health"                 # "status":"ok","database":"up"
   curl -s -o /dev/null -w '%{redirect_url}\n' "$API/api/auth/spotify"
   # client_id: the new application. redirect_uri and scope: unchanged
   curl -s "$API/api/auth/me"                # "user":null,"spotifyAccess":false
   curl -s "$API/api/artists/search?q=test"  # 401 SPOTIFY_ACCESS_RESTRICTED
   ```

   These prove the client ID, not the secret. The secret is proven by step 5.
5. **[owner]** With an allowlisted account: sign in (the consent screen names
   the new application, and a new account accepts the Terms), preview a Mix and
   a Discover playlist, play a preview with Listen here and with Play on a
   device, save to Spotify with a cover, and confirm Library. Then Disconnect
   Spotify and sign in again.
6. **[owner]** Local development: disconnect in the local app, replace both
   values in `apps/api/.env`, restart the API and sign in.

Rollback, while the previous application exists: disconnect the accounts
connected through the new application, restore the previous pair in one staged
change, deploy, and sign in again.

## 29. Search indexing and Search Console

### 29.1 What is indexable

| URL | Response | Indexing |
|---|---|---|
| `/`, `/privacy`, `/terms` | 200 | Indexable, self-referencing canonical on `https://melofuse.app`, listed in `sitemap.xml` |
| `/create`, `/create/*` client routes, `/library`, `/stats`, `/spotify-access` | 200 | `noindex` in the HTML and in `X-Robots-Tag` |
| `/app`, `/app/mix`, `/app/discover`, `/app/ai`, `/app/library`, `/app/stats` | 302 | Redirect to the current route, which is `noindex` |
| Any other path on `melofuse.app` | 404 | Not indexed |
| `api.melofuse.app` | Any | `X-Robots-Tag: noindex` |
| `blendifymusic.com` | Redirect | Moves to the same path on `melofuse.app` (section 27) |

`robots.txt` allows everything: a crawler has to fetch a page to see its
`noindex`. There is no `hreflang`, because the interface language is chosen in
the browser and every language shares one URL. Do not add it without separate
URLs per language.

### 29.2 Migrating the property from `blendifymusic.com`

References:
[Site moves with URL changes](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes),
[Change of Address tool](https://support.google.com/webmasters/answer/9370220),
[Verify site ownership](https://support.google.com/webmasters/answer/9008080).

Preconditions: the route documents of section 3 are live, and the redirect
answers `301` (section 27.3).

1. **Confirm the old property.** In Search Console, with the Google account
   that will run the move, open `blendifymusic.com`. It must be a **Domain**
   property and the account must be an **Owner** of it.
2. **Verify the new domain.** Add property → **Domain** → `melofuse.app`, with
   the same account. Copy the `google-site-verification=…` value and create it
   in Cloudflare → zone `melofuse.app` → DNS → Records → `TXT`, name `@`. Do not
   replace the existing SPF `TXT`; both records coexist. Click **Verify**
   (retry later if the record has not propagated).
3. **Submit the sitemap.** Property `melofuse.app` → Sitemaps →
   `https://melofuse.app/sitemap.xml`. It must read as Success with 3 URLs.
4. **Inspect the three public URLs.** Property `melofuse.app` → URL Inspection →
   **Test live URL** for `/`, `/privacy` and `/terms`. Each must be available to
   Google with itself as the user-declared canonical. Then **Request indexing**.
5. **Change of Address.** Property `blendifymusic.com` → Settings →
   **Change of address** → choose `melofuse.app` → **Validate & update**. Submit
   only when the critical checks pass.
6. **Record the date.** Google applies the move signal for 180 days from here.

### 29.3 What must not be removed

- The `blendifymusic.com` Search Console property and its owner access.
- The `google-site-verification` `TXT` record of **both** zones. Google drops the
  verification when the record goes away.
- The `301` rule, the proxied apex record and the zone. Google asks for the
  redirects to stay at least 180 days and generally at least one year.
- The registration of `blendifymusic.com`, for at least one year.

A move can be cancelled from the Change of Address tool within the 180 days,
after removing the redirects.
