# Melofuse product media

Screenshots used in the root `README.md`. Keep this set small, current, and
free of personal Spotify data. The social preview card lives in
[`docs/brand/`](../brand/) and is described at the end of this file.

```text
docs/media/
├── landing.webp                # landing, desktop viewport, 1280×800
├── mobile-landing.webp         # landing, mobile viewport, 390×844
├── create-home.webp            # Create home (Spotify Mode)
├── create-with-ai-review.webp  # Create with AI: interpreted request to confirm
├── create-with-ai-result.webp  # Create with AI: generated preview (Spotify Mode)
├── mix-artists.webp            # Mix preview — artists
├── mix-genres.webp             # Mix preview — genres
├── discover-artist.webp        # Discover preview — artist seed
├── discover-track.webp         # Discover preview — song seed
├── playlist-preview.webp       # Preview playback (Connect device mode)
├── library.webp                # Library
└── stats.webp                  # Stats
```

Product Tour images in this folder are the README assets, and they are real
captures of the hosted app: no mockups, generated images or synthetic data. The
two landing images are taken signed out. The rest show Spotify Mode (Generate →
Preview → Save to Spotify), with real catalog examples from an allowlisted
account, provided or authorized by the owner. Public Guest access and Soundiiz transfer are
implemented but disabled in production, so there is no Guest or transfer
screenshot; `guest-transfer.webp` was removed. Add one back only when that
capability is enabled again, or label it clearly as temporarily restricted.

`npm run docs:screenshots` remains a **synthetic** Playwright pipeline for
local/testing regeneration only (mocked API, fictional artists, no real
Spotify/AI). Do not use it to refresh Product Tour media once real captures
are in place.

## Conventions

Shared sizing (real Product Tour and synthetic script):

- Capture at 1280×800 (desktop) or 390×844 (mobile), in English, with browser
  chrome/devtools hidden. Mix and Discover previews and the Create with AI
  result use 1280×1100, scrolled to the preview title, so the track list and
  explicit-content badges are visible.
- Product Tour screenshots are plain, uncropped viewport or top-of-page
  captures, with no decorative frame.
- Keep every screenshot under ~100 KB when practical; the whole set should stay
  well under 1 MB. Real catalog artwork may need a lower `cwebp` quality.

### Synthetic script only (`npm run docs:screenshots`)

These rules apply to the mocked pipeline, not to owner Product Tour captures:

- Never make a real Spotify, Last.fm, Soundiiz, or AI-provider call from the
  script. Mock Melofuse's API at the browser boundary with Playwright's
  `page.route`, the same technique as `apps/web/e2e/fixtures`, and use
  generic, non-personal data: a user with no display name or avatar,
  representative playlist and stats data, and synthetic tracks. Block every
  request that is not to the local dev server.
- Create with AI screens reuse the deterministic session fixtures in
  `apps/web/e2e/fixtures/ai-sessions.ts`, the same ones behind
  `npm run visual:ai -w @melofuse/web`, with the artists and prompt overridden
  by fictional ones. No prompt reaches a model.
- Use fictional artists, songs and albums, and artwork generated locally
  (SVG gradients served by the mock). Use a user without a real name or
  avatar (for example `Demo User`). Exception: the landing hero and the Create
  with AI example chips are rendered by the app itself and mention real artist
  names from its source; they are not provider data.

## Regenerating screenshots

```bash
npm run docs:screenshots                          # all screenshots into docs/media
npm run docs:screenshots -- --only mix-artists,library,playlist-preview
npm run docs:screenshots -- --out /tmp/check      # render elsewhere, e.g. to verify

# Worktree-safe: reuse an already-running Vite (mocks still isolate /api)
MELOFUSE_DOCS_SHOTS_ORIGIN=http://127.0.0.1:5177 \
MELOFUSE_DOCS_SHOTS_USE_EXISTING=1 \
npm run docs:screenshots
```

The script lives in [`scripts/docs-screenshots/`](../../scripts/docs-screenshots/).
It needs the repository dependencies (`npm ci`), Chromium for Playwright and
`cwebp` (`brew install webp`). By default it starts its own Vite instance on
`http://127.0.0.1:5173` with `VITE_API_URL` pointing at that same origin, and
refuses to run if the port is already taken, so it can never reach a local API
or a real one. Set `MELOFUSE_DOCS_SHOTS_ORIGIN` (and optionally
`MELOFUSE_DOCS_SHOTS_USE_EXISTING=1`) when another worktree already holds 5173.
No credentials, `.env` files or accounts are involved.

- **Synthetic data only:** fictional artists, songs and albums plus SVG artwork
  generated in `scripts/docs-screenshots/`, and the Create with AI fixtures from
  `apps/web/e2e/fixtures/ai-sessions.ts`. Every API response is mocked with
  `page.route`; unmocked `/api/**` calls get a 404.
- **External requests blocked:** a context-level route lets through only
  `http://127.0.0.1:5173`, serves artwork from local data, and aborts
  and reports everything else. The run prints the blocked requests, or
  `No non-local requests were attempted.`
- **Fonts:** Funnel Display and Funnel Sans are bundled with the app
  (`apps/web/src/assets/fonts/`) and load from the local dev server, so the
  run makes no external request.
- **Output:** WebP at quality 80 under the 100 KB budget (the script fails
  above it); `landing.webp` is the flat landing composited into the branded
  frame. Dimensions are listed above.

The script does not log in and does not touch the app's access guards. Do not
open the generated images in an AI session (see below); review the output by
eye yourself.

Never make a real Spotify, Last.fm, Soundiiz or AI-provider call to produce a
screenshot, and do not use production or a real account. Replacing a file does
not remove earlier versions from Git history: previous images remain
retrievable from past commits, and rewriting history is an owner decision.
See [`docs/engineering/ai-development.md`](../engineering/ai-development.md).

## Synthetic hero mockup

For its own `landing.webp` output, the script composites the flat landing screenshot into a branded frame
(gradient background, rounded card, soft shadow) at 1600×1000. It is a
one-off compositing step inside the script, not a build dependency.

## Converting to WebP

`sips -s format webp` does **not** work on this machine (fails with
`Error 13: an unknown error occurred`). Use `cwebp` instead (Homebrew:
`brew install webp`):

```bash
cwebp -q 80 screenshot.png -o docs/media/screenshot.webp
```

## Social preview

`docs/brand/social-preview.svg` is the vector source and
`docs/brand/social-preview.png` (1280×640, the size GitHub recommends; PNG,
under 1 MB) is the exported card. It uses the Melofuse master-cut isotype and
wordmark, the approved tagline, and the Listening Room charcoal, amber and
cream palette, with no UI screenshot and no third-party logos. All text is
outlined, so the SVG renders the same without fonts.

Both files come from the approved Melofuse identity kit, which also owns the
export; do not redraw or re-export them by hand. The isotype and lockup SVGs
next to them are copies from the same kit.

GitHub does not read the
file from the repository: upload it under Settings → General → Social preview.
