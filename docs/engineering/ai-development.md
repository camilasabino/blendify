# AI-assisted development policy

This is the single policy for Claude Code, Cursor and any MCP integration used
to develop Melofuse. Rules live only here. `.claude/rules/ai-development.md`,
`.cursor/rules/ai-development.mdc` and `CLAUDE.md` point to this file and must
not restate or extend it; to change a rule, change this file. The runtime
Create with AI boundary is a separate matter:
[`ai-data-handling.md`](ai-data-handling.md).

Default: **work autonomously with the product and its integrations; keep
secrets, private data and irreversible actions out of reach.**

## Two different contexts

- **Automated tests and CI** never call real providers. They use mocks, fakes,
  synthetic fixtures and disposable local infrastructure, and need no provider
  credentials. This is a determinism and cost rule for test suites. It does
  not restrict investigation.
- **Investigation, debugging, QA and documentation** may use the real product
  and real providers, within the rules below. "Tests must be mocked" is never
  a reason to refuse one of these tasks.

## Allowed by default

- Read-only provider requests needed for the task, within each provider's
  terms, rate limits and the app's request budget.
- Running real verifications against any provider, Spotify included, and
  analyzing aggregated or sanitized technical results: status and error codes,
  rate-limit headers, timings, counts, match rates, response shapes, pass/fail.
- Inspecting public metadata (for example Last.fm artists, tracks, tags, MBIDs)
  and the relevant fields of real responses, except where a provider's own
  terms say otherwise (see [Provider terms](#provider-terms)). Select the fields
  the question needs; avoid bulk dumps and do not commit real payloads.
- Using a locally configured credential *through* the app or a script that
  loads it itself, without printing, reading or pasting its value.
- Taking and reviewing screenshots of Melofuse's own interface, local or
  hosted, and synthetic captures such as `npm run visual:ai` and
  `npm run docs:screenshots` output or `docs/media/`. This needs no special
  authorization. A capture must not expose a secret such as a token or a
  callback URL.
- Local app instances, isolated browser contexts and public signed-out pages.

## Allowed within an authorized task

- QA, debugging or documentation on the owner's allowlisted demo account, once
  the task calls for it and the owner has completed the login. This includes
  generating previews and Product Tour captures. Saving or changing playlists
  is included when the task asks for it.

An authorization covers every operation reasonably contained in it, for the
duration of the task. Do not ask again for each query, screenshot, generation
or retry. Ask again only when the work leaves the granted scope or reaches the
next section.

## Needs specific authorization

- Additional spend, including calls to a paid model provider. An approval
  states a scope (a task, a number of runs or a budget) and covers the calls
  inside it. A configured API key is not an approval.
- Intensive benchmarks and load tests, including each `eval:ai` run, and each
  remote Langfuse export.
- Sensitive production changes: deploys, configuration, infrastructure,
  production data.
- Destructive or irreversible actions: account deletion, mass playlist
  deletion, infrastructure teardown, credential rotation, history rewrites.

## Never

- Read, print or transmit secret values: API keys, OAuth tokens, session
  cookies, private keys, `.env` secrets, production credentials.
- Read database dumps, backups or production logs, or query production
  databases, Redis, Railway variables or secret stores.
- Access other people's private data or operate on non-demo accounts.
- Use the owner's personal browser profile or unrelated authenticated sessions.
- Work around a `deny` rule with another tool, a script or a copy of the file.
- Commit secrets, session artifacts (storage state, HAR, `.env`) or private
  audit documents.

## Provider terms

A contractual restriction applies to the provider that imposes it and only as
far as its terms reach. It is not extended to other providers, and this policy
adds no general ban on top of it.

- **Spotify.** The [Developer Terms](https://developer.spotify.com/terms)
  (Section IV.4.1, as updated December 8, 2026) prohibit inputting Spotify
  Content into an AI-assisted development tool, other than Spotify's
  documentation, sample materials and APIs. So do not load restricted Spotify
  Content, such as catalog or account data from API responses, into model
  context: have the code that calls Spotify reduce the result to aggregated or
  sanitized technical output first. Writing, running and verifying code against
  Spotify is otherwise allowed.
- **Last.fm and other providers.** The Spotify restriction above does not apply
  to them. Follow each one's own terms, for example the
  [Last.fm API Terms of Service](https://www.last.fm/api/tos).

## Controls and their strength

| Control | Kind | What it does | Limits |
| --- | --- | --- | --- |
| `.claude/settings.json` `permissions.deny` for `Read(...)` | Enforced by Claude Code | Blocks Read, Edit, Write, Grep/Glob (best-effort for search scope) and recognized Bash file commands (`cat`, `head`, `sed`, ...) on matching paths | Does not stop indirect reads: a Python/Node subprocess, `grep -r` from a parent directory, a script, or any MCP server that opens files itself |
| `.claude/settings.json` `deny` for `railway variables/logs/run/connect/ssh`, `pg_dump`, `printenv` | Enforced, pattern-based | Blocks the obvious production-data commands | Command-prefix matching; trivially bypassed by wrappers or other tools |
| `deny` for Railway log/variable/credential/trace tools | Enforced | Removes tools that return production secrets/logs | Other MCP servers are not covered |
| `ask` for Playwright/DevTools script evaluation | Enforced prompt | Forces a human decision before arbitrary page JS | Relies on the human reading the prompt |
| `permissions.disableBypassPermissionsMode` | Enforced | Prevents bypass-permissions mode in this project | A managed policy or user-level settings can still differ |
| `.cursorignore` | Best-effort | Excludes paths from Cursor indexing and agent context | Terminal and MCP tool calls can bypass it; verify in Cursor (see below) |
| `.gitignore` | Best-effort | Keeps artifacts out of Git | Does not protect already-tracked files or history |
| `.claude/rules/ai-development.md`, `.cursor/rules/ai-development.mdc` | Instructions | Point the model to this policy | Not enforcement |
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
`.melofuse/`, `.playwright-mcp/`, Playwright reports, traces and
`test-results/`, HAR files, browser storage state, provider response
recordings that contain tokens, and `.cursor/mcp.json` when it holds tokens.

Not protected, and open for visual review: tracked media under `docs/media/` and
`docs/brand/`, and the synthetic `visual:ai` captures in
`apps/web/visual-review-screens/`. That directory is git-ignored and holds only
PNGs; traces, reports and failure artifacts stay under `test-results/`.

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
- Never point a local `.env` at a production database or Redis, and do not copy
  production secrets into the workspace.
- Test fixtures use placeholder identifiers (`track-1`, `playlist-1`).

## Browser and MCP tools

Project-level enforcement is limited to the `deny`/`ask` rules above. MCP
servers and their configuration are user-level. Review `.mcp.json` /
`.cursor/mcp.json` if one is ever added; `.cursor/mcp.json` is git-ignored
because it may hold tokens.

Screenshot workflows (synthetic script and real Product Tour captures) are
documented in [`docs/media/README.md`](../media/README.md).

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
  in sessions that may have touched secrets; consider the telemetry and
  feedback opt-out environment variables in the Claude Code docs.
- [ ] **Cursor Privacy Mode:** confirm it is on for every account used on this
  repository, and confirm its retention guarantees in Cursor's current
  documentation (not reachable when this was written, so unverified).
- [ ] **Cursor indexing and remote retention:** confirm what is uploaded for
  indexing, and that `.cursorignore` is honored in Agent/terminal flows.
- [ ] **Third-party model routing:** note which model providers receive
  prompts for each tool and whether they have their own retention terms.
- [ ] **Browser/MCP artifacts:** periodically review `.playwright-mcp/`,
  `test-results/` and MCP-server caches on the machine; keep secrets out of
  backups synced to shared drives.
- [ ] **Spotify contractual conditions:** re-check Section IV.4 of the Developer
  Terms when Spotify updates them.
- [ ] **Manual validation in the tools:** open Cursor and Claude Code in this
  repository and confirm a harmless canary file in each protected secret
  category is not offered or readable.

## Accidental exposure

If an AI session accessed a secret or third-party private data:

1. Stop the tool or session.
2. Do not reproduce the exposed secret in reports, commits or chat.
3. Identify the data category and destination (which tool, which provider)
   without having AI inspect it further.
4. Notify the owner.
5. Review local (`~/.claude/projects/`, Cursor history) and remote retention.
6. Rotate affected credentials if needed.
7. Decide whether the incident response runbook applies.
8. Fix the access path (exclusion, permission, workflow) before resuming.

Do not delete session histories or potential evidence automatically; that is
an owner decision after step 7.
