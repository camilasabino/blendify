# Melofuse Web

React 19 single-page app for Melofuse, built with Vite. It renders the
product (Mix, Discover, Create with AI, Library, Stats) and talks only to the
Melofuse API.

Product overview and setup: [root README](../../README.md). Deployment:
[`docs/deployment.md`](../../docs/deployment.md).

## Routes

`/` is the public landing (how to get in) and `/create` is the application home
(what to do). They are different responsibilities: the landing is the
acquisition surface and `/create` is the product home.

The API decides who can create playlists: `GET /api/auth/me` returns
`spotifyAccess`. When it is `false`, navigation stays in place: `/create` keeps its
options and explains access, every screen under it shows an access notice, and any stored Guest result or AI session is cleared. A
`SPOTIFY_ACCESS_RESTRICTED` response re-reads the session, so an open tab
catches up. This is presentation only; the API enforces access.

| Route | Screen | Availability |
|---|---|---|
| `/` | Landing | Everyone; a valid Spotify session is sent to `/create` |
| `/terms` | Terms of Use | Everyone |
| `/privacy` | Privacy policy | Everyone |
| `/spotify-access` | Why a Spotify account cannot connect | Everyone; opening it does not start Spotify login |
| `/create` | App Home (Mix, Discover, Create with AI) | Everyone; explains access without `spotifyAccess` |
| `/create/mix`, `/create/discover` | Mix and Discover | Callers with `spotifyAccess` |
| `/create/ai` | Create with AI | Callers with `spotifyAccess`, behind the feature flag below |
| `/library`, `/stats` | Library and Stats | Spotify only; Guests are redirected to `/create` with a notice |

The former `/app` URLs of these six app routes redirect to them, keeping the
query string: `public/_redirects` on the hosted app and
`src/lib/legacy-app-routes.ts` in the client router. Other paths under `/app`
are unknown. The API's post-login redirect targets `/create` directly, so a web
rollback past these routes has constraints (see the deployment guide).

Routes live in `src/App.tsx` and are lazy-loaded. Access is derived from the
current session in `src/lib/capabilities.ts` (`guest` or `spotify` mode, plus
`spotifyAccess`).

`/create` is also where the app converges: the App Shell logo links to it, a
successful Spotify callback lands there by default, and logout and account
deletion both end there in Guest Mode.

## Entering and leaving Spotify Mode

A login started from the landing page ends on `/create`. A connection or
reconnection started from a Guest-capable route inside the app comes back to
that route: `src/lib/app-return-target.ts` remembers it in `sessionStorage`
and `src/components/layout/app-shell.tsx` consumes it when the callback lands
on `/create`. The target is one-shot, expires after 15 minutes, and is only ever
one of `/create/mix`, `/create/discover` or `/create/ai` (the last one only while the
Create with AI flag is on) — absolute URLs, `//host`, query strings, fragments
and Spotify-only routes are refused, and a failed attempt drops any pending
target so it cannot redirect a later login. Create with AI uses the same
mechanism: its session stays in `sessionStorage`, nothing is published
automatically, and Save is available again after the reconnect.

Logout moves from Spotify Mode to Guest Mode rather than leaving the product:
it cancels auth-bound work, clears user-scoped queries and ends on `/create`.
Successful account deletion ends there too.

## Guest and Spotify capabilities

With `spotifyAccess`, Guests can generate and preview playlists, and transfer
them through Soundiiz when the API offers a transfer token. Signed-in users can
also publish to Spotify, use the Library and Stats, and control playback.
Spotify tokens never reach the browser: authentication is an HTTP-only session
cookie set by the API, and requests use `credentials: 'include'`.

On the hosted app, Guest Mode and Soundiiz transfer are currently switched off
(`GUEST_SPOTIFY_ACCESS_ENABLED=false`, `GUEST_TRANSFER_ENABLED=false`); only
allowlisted Spotify accounts reach Spotify-backed routes. The Guest UI paths
remain in the codebase for local enablement and future reopening.

## Preview playback (Spotify Mode)

After Mix, Discover, or Create with AI produces a preview, Spotify Mode can
play tracks without leaving the page:

- **Listen here** — Spotify Embed (iFrame API) in the preview surface.
- **Play on a device** — Spotify Connect via `GET /api/player/devices` and
  `POST /api/player/play`, with an explicit device selector when more than one
  compatible device is available. Unsaved previews send track `uris`; saved
  playlists can use a playlist `contextUri`.

Playback needs Spotify Premium and an reachable device for Connect. Library
does not embed or Connect-play saved creations; it links out to Spotify when a
publication is still available.

## Create with AI

`VITE_AI_CREATION_ENABLED` decides whether `/create/ai` and its navigation item
exist: `true` shows them, any other non-empty value hides them, and an unset
value follows the build mode (on in development, off in production builds).
Production deploys set it to `true`. It is a build-time value, not a runtime
switch.

The browser never calls the AI service. All AI requests go to the API under
`/api/ai/sessions`, and the AI service is not reachable from a browser. A Guest
session's access key is kept in `sessionStorage` for the tab and sent only in
the `X-Ai-Session-Key` header. See
[`docs/engineering/ai-data-handling.md`](../../docs/engineering/ai-data-handling.md).

## Stack

React 19, Vite, TypeScript, React Router, TanStack Query, React Hook Form and
Zod, Tailwind CSS 4, and Zustand.

- **Server state** goes through TanStack Query.
- **Zustand** holds `stores/playlist-run-store.ts` (the single in-flight or
  finished Mix/Discover run, including its Spotify preview and save state, which
  survives navigation inside the app; a Spotify preview also survives a refresh
  through the `melofuse.spotifyPreview` reference in `sessionStorage`, restored
  with `GET /api/previews/:previewId`), `stores/generation-store.ts` (epoch and
  `AbortController` for Create with AI) and `stores/auth-store.ts` (current
  user; its migration to TanStack Query is tracked in the code conventions).
- **Design system**: Tailwind tokens in `src/index.css` (charcoal and amber
  palette), primitives in `src/components/ui/`.
- **i18n**: English, Spanish, and Brazilian Portuguese in `src/i18n/locales/`.
  `?lang=en|es|pt` selects a language (see the root README).
- **Contracts**: request and response types are inferred from
  `@melofuse/contracts`; `src/lib/api.ts` parses responses with its schemas.

## Configuration

```bash
cp apps/web/.env.example apps/web/.env
```

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Public API origin, compiled into the bundle. Production builds require an `https` origin without path or trailing slash. Local default: `http://127.0.0.1:3000`. |
| `VITE_AI_CREATION_ENABLED` | Create with AI flag described above. |

Never put a secret in a `VITE_*` variable. Use `http://127.0.0.1:5173` as the
local origin; Spotify rejects `localhost` redirect URIs.

## Commands

Run from the repository root, or with `-w @melofuse/web`:

```bash
npm run dev:web                 # Vite on http://127.0.0.1:5173
npm run build:web               # build contracts, typecheck, bundle
npm run test:web                # Vitest (jsdom)
npm run test:cov:web            # Vitest coverage (gitignored apps/web/coverage/)
npm run lint -w @melofuse/web   # oxlint
npm run test:e2e                # Playwright (Chromium)
npm run visual:ai -w @melofuse/web   # Create with AI states; screenshots in visual-review-screens/ unless CI is set
```

## Tests

Vitest with Testing Library covers components, hooks, and pages. The
Playwright suite in `e2e/` drives a real browser and mocks Melofuse's own API
with `page.route` (`e2e/fixtures/`). It never reaches Spotify, Last.fm,
Soundiiz, or an AI provider, and it must stay that way.

CI runs `test:e2e` in the `e2e` job and `visual:ai` in the `visual` job.

`test:e2e`, `test:e2e:ui` and `visual:ai` share the same isolation
(`e2e/isolation/`), with no setup and no need to stop `npm run dev`:

- Each run starts its own Vite server from the current checkout, on a free
  port. It never reuses a running server, and `PLAYWRIGHT_BASE_URL` is rejected.
- The app is served with `VITE_API_URL=http://api.melofuse-e2e.invalid`.
  `VITE_*` values from the shell and from `.env*` files are ignored.
- Requests are denied by default. A request that no mock handles is blocked and
  fails the test with its method and path, whether it goes to the API, a
  provider, or another local server. Mock it with `page.route` in the test or
  in `e2e/fixtures/`.

Import `test` from `e2e/fixtures/test`: that fixture installs the request guard.

### Credential hygiene

When a Playwright test fails, the `qa-diagnostic` attachment and the terminal
line that starts with `QA diagnostic (credential values redacted)` are the
notes to copy. They keep method, sanitized URL, status, duration, and request
id. Sensitive header values are replaced with `redacted`.

```text
GET https://127.0.0.1:5173/api/auth/spotify/callback?code=redacted&state=redacted status=302
  X-Ai-Session-Key: redacted
  Cookie: redacted
```

The examples above use the marker `redacted`, not a real credential. Do not
replace it with a live key to try the formatter.

Do not copy these into a transcript, handoff, ticket, or chat, even when the
value looks expired or like a fixture:

- Playwright traces and the HTML report's network panel
- `apps/web/test-results/` and `apps/web/playwright-report/` (gitignored; CI
  uploads them only after the `e2e` or `visual` job fails, and keeps them for
  7 days)
- Screenshots and `error-context.md` snapshots when the page is showing a
  token, a callback URL, or an account identifier
- `.playwright-mcp/` console logs and page snapshots
- Browser DevTools Network, Application (cookies / storage), or a copied
  cURL command
- `curl -i` / `curl -si` output that includes `Set-Cookie` or `Authorization`

Traces are not sanitized. A trace records headers (`Authorization`, `Cookie`,
`Set-Cookie`, `X-Ai-Session-Key`), storage (including a Guest AI access key),
and full URLs. Video and HAR are off, and tests do not write a Playwright
`storageState` file. Being gitignored does not make a trace safe to paste.

Playwright MCP and Chrome DevTools are outside this repo. Their network and
storage panes can show a live secret. Record method, host, path, status, and
request id from the sanitized diagnostic instead of copying that pane. When
checking the `melofuse_session` cookie flags, write down `HttpOnly`, `Secure`,
`SameSite`, `Path`, and `Domain` only.

## Layout

```text
src/
├── pages/        # route-level screens
├── components/   # by feature: ai, artists, genres, layout, playlist, tracks, ui
├── hooks/        # feature hooks (auth, capabilities, AI session, ...)
├── stores/       # Zustand stores
├── lib/          # API client, error mapping, generation streaming, helpers
├── i18n/         # locales and translation helpers
└── assets/       # brand and Spotify attribution assets
e2e/              # Playwright specs and API fixtures
config/           # build-time configuration checks
```

Feature logic lives next to its feature; see
[`docs/engineering/code-conventions.md`](../../docs/engineering/code-conventions.md).
