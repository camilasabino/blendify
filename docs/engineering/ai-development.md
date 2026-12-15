# AI-assisted development: data handling

Scope: Claude Code, Cursor and any MCP integration (Playwright, Chrome
DevTools, Railway) used to develop Blendify. This is separate from the runtime
Create with AI boundary in [`ai-data-handling.md`](ai-data-handling.md), which
is unchanged.

Strategy: **keep restricted data out of AI tools.** Provider retention
policies are a backstop, never the control.

## Rules

1. Work with tracked source code and synthetic fixtures.
2. Never read or transmit real Spotify content into an AI session.
3. Never give restricted Spotify Developer Materials to an AI tool unless every
   applicable contractual condition has been verified by the owner.
4. Never read production credentials, user records, logs or database dumps.
5. Never use production or authenticated Spotify browser sessions for automated
   development or visual QA.
6. Never paste real provider responses or screenshots into an AI conversation.
7. Never inspect a protected artifact as a workaround for an exclusion
   (terminal, scripts, MCP, copying it elsewhere).
8. On accidental exposure, follow [Accidental exposure](#accidental-exposure).
9. Use provider fakes and disposable local infrastructure; automated tests never
   call real providers.
10. Never commit secrets, private audit documents or session artifacts.

## Controls and their strength

| Control | Kind | What it does | Limits |
| --- | --- | --- | --- |
| `.claude/settings.json` `permissions.deny` for `Read(...)` | Enforced by Claude Code | Blocks Read, Edit, Write, Grep/Glob (best-effort for search scope) and recognized Bash file commands (`cat`, `head`, `sed`, ...) on matching paths | Does not stop indirect reads: a Python/Node subprocess, `grep -r` from a parent directory, a script, or any MCP server that opens files itself |
| `.claude/settings.json` `deny` for `railway variables/logs/run/connect/ssh`, `pg_dump`, `printenv` | Enforced, pattern-based | Blocks the obvious production-data commands | Command-prefix matching; trivially bypassed by wrappers or other tools |
| `deny` for `mcp__claude-in-chrome__*` and Railway log/variable/credential/trace tools | Enforced | Removes tools that act in the user's real Chrome profile or return production data | Other MCP servers are not covered |
| `ask` for Playwright/DevTools script evaluation | Enforced prompt | Forces a human decision before arbitrary page JS | Relies on the human reading the prompt |
| `permissions.disableBypassPermissionsMode` | Enforced | Prevents bypass-permissions mode in this project | A managed policy or user-level settings can still differ |
| `.cursorignore` | Best-effort | Excludes paths from Cursor indexing and agent context | Terminal and MCP tool calls can bypass it; verify in Cursor (see below) |
| `.gitignore` | Best-effort | Keeps artifacts out of Git | Does not protect already-tracked files or history |
| `CLAUDE.md`, `.cursor/rules/ai-development.mdc` | Instructions | Tell the model the rules above | Not enforcement |
| Account settings, retention, workspace layout | Owner-managed | See [Owner checklist](#owner-verification-checklist) | Not verifiable from the repository |

`Read` deny rules are not a security boundary against Bash or subprocesses.
Do not describe them as one.

### Optional: Claude Code sandbox

Claude Code's Bash sandbox (`sandbox.enabled`, `sandbox.filesystem.denyRead`,
`sandbox.network.allowedDomains`) adds OS-level filesystem and network
isolation to Bash and the programs it starts, which closes the subprocess gap
for those paths. It is not enabled in the shared settings because it has not
been validated against this repo's workflows (Docker, `uv`, local ports, npm
registry access) and it does not cover Read/Edit tools or local MCP servers.
Owners who want it can try it in the untracked `.claude/settings.local.json`,
mirroring the `deny` paths in `denyRead`, and keep `allowUnsandboxedCommands`
at its default so failing commands prompt instead of breaking.

## Protected artifact categories

Excluded from Git (`.gitignore`), Claude Code (`deny`) and Cursor
(`.cursorignore`): real env files (`.env.example` templates stay readable),
private keys and credentials, database dumps and backups, logs and
`.blendify/`, `.playwright-mcp/`, Playwright reports, traces and
`test-results/`, HAR files, browser storage state, provider response
recordings, `.cursor/mcp.json` when it holds tokens, and documentation
screenshots that are not yet verified as synthetic (`docs/media/*.webp`,
`docs/brand/social-preview.png`).

Workspace source and planning documents stay readable, including untracked
paths such as `docs/private/`, `docs/specs/`, `docs/followups/`,
`docs/audits/`, `docs/compliance/`, `.local-design/`, and `.claude/handoffs/`.
Those planning documents stay out of Git. Do not commit them.

Tracked synthetic fixtures (`apps/web/e2e/fixtures/`, `apps/web/src/test/`,
`packages/contracts/ai-service/*.fixtures.json`) and SQL migrations stay
accessible.

Keep production backups, exports and private operational material **outside the
workspace directory**. Some of the paths above are excluded only by the local
`.git/info/exclude` on the owner's machine; the shared `.gitignore` now covers
them for everyone.

## Safe local development

- Use the shared Docker Compose PostgreSQL/Redis (`npm run infra:start`), a disposable
  database per developer, and `.env.example` values or fake placeholders. Reset
  with `npm run reset`.
- Never point a local `.env` at a production database, Redis or provider. If a
  real Spotify/Last.fm credential is needed for a human-only manual check, the
  human runs it outside any AI session.
- Tests need no provider credentials: API (`npm run test:api`), web
  (`npm run test:web`), contracts, AI service (`npm run test:ai`) and Playwright
  (`npm run test:e2e`) run against mocks and the synthetic fixtures. Fixtures use
  placeholder identifiers (`track-1`, `playlist-1`).
- Paid or real-model runs stay manual and approved per run (see `CLAUDE.md`).

## Browser and MCP tools

Allowed: local app instances with synthetic fixtures, mocked API responses
(Playwright `page.route`), fresh isolated browser contexts with no stored
authentication, synthetic screenshots and traces.

Not allowed: inspecting production Blendify sessions, reading real cookies or
OAuth tokens, inspecting production network responses, accessing production
databases, logs or secret values, or driving an existing authenticated Spotify
browser session.

Project-level enforcement is limited to the `deny`/`ask` rules above. The
Playwright and Chrome DevTools MCP servers stay available for local work;
nothing in the repository prevents them from being pointed at a production URL
or at a browser profile with real sessions, so the owner should ensure they use
isolated profiles (owner-side). MCP servers and their configuration are
user-level and were not modified. Review `.mcp.json`/`.cursor/mcp.json` if one
is ever added; `.cursor/mcp.json` is git-ignored because it may hold tokens.

## Screenshot regeneration

The existing mocked Playwright workflow is sufficient to produce fully
synthetic screenshots: `apps/web/e2e/fixtures/` provides deterministic API
mocks and Create with AI sessions with placeholder tracks and no artwork from
Spotify. Procedure (details in [`docs/media/README.md`](../media/README.md)):

1. Start the local web app (`npm run dev:web`) with no real credentials.
2. In a scratch directory outside the repo, write a Playwright script that
   mocks every endpoint the screen needs using the shared fixtures, and aborts
   any request whose origin is not `http://127.0.0.1:5173`.
3. Capture at the documented viewport, convert with `cwebp`, review by eye
   (human), then replace the file.

Replacing files in the current tree does **not** remove earlier versions from
Git history; the previous images remain retrievable from past commits. History
rewriting is out of scope and an owner decision.

## Owner verification checklist

Not verified by this repository and not changed by this work. Keep the concepts
separate; none implies another.

- [ ] **Training opt-out (Claude Code):** consumer plans train only if the
  "Help improve Claude" setting is on; commercial terms (Team, Enterprise, API)
  do not train on Claude Code data. Confirm the account type and setting.
- [ ] **Remote retention (Claude Code):** standard retention is 30 days (5
  years if consumer training is on). Feedback, `/bug` and `/share` transcripts
  are retained longer.
- [ ] **Zero Data Retention:** available only to qualified Enterprise
  organizations enabled by Anthropic. A consumer subscription does not provide
  it. Do not assume it.
- [ ] **Local session history:** transcripts are plaintext under
  `~/.claude/projects/` (30 days by default, `cleanupPeriodDays`). Auto-memory
  and session resumption read from there. Decide whether to purge after any
  incident, only with owner approval.
- [ ] **Feedback and transcript sharing:** avoid `/feedback`, `/bug`, `/share`
  in sessions that may have touched restricted data; consider the telemetry and
  feedback opt-out environment variables in the Claude Code docs.
- [ ] **Cursor Privacy Mode:** confirm it is on for every account used on this
  repository, and confirm its retention guarantees in Cursor's current
  documentation (not reachable when this was written, so unverified).
- [ ] **Cursor indexing and remote retention:** confirm what is uploaded for
  indexing, and that `.cursorignore` is honored in Agent/terminal flows.
- [ ] **Third-party model routing:** note which model providers receive
  prompts for each tool and whether they have their own retention terms.
- [ ] **Browser/MCP artifacts:** periodically review `.playwright-mcp/`,
  `test-results/` and MCP-server caches on the machine; keep them out of AI
  access and out of backups synced to shared drives.
- [ ] **Spotify contractual conditions:** the owner decides whether any
  restricted Spotify Developer Materials may ever be given to AI tools.
- [ ] **Manual validation in the tools:** open Cursor and Claude Code in this
  repository and confirm a harmless canary file in each protected category is
  not offered or readable.

## Accidental exposure

If an AI session accessed restricted content or a secret:

1. Stop the tool or session.
2. Do not reproduce the exposed content in reports, commits or chat.
3. Identify the data category and destination (which tool, which provider)
   without having AI inspect it further.
4. Notify the owner.
5. Review local (`~/.claude/projects/`, Cursor history) and remote retention.
6. Rotate affected credentials if needed.
7. Decide whether the incident response runbook applies.
8. Fix the access path (exclusion, permission, workflow) before resuming.

Do not delete session histories or potential evidence automatically; that is
an owner decision after step 7.
