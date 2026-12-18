# Generation benchmark

Measures playlist generation against the real Spotify and Last.fm APIs, with a
hard request budget. It is a manual tool: nothing in dev, CI, hooks or the
product runtime invokes it.

It compiles the API into `apps/api/.cache/generation-benchmark` (never `dist`,
which belongs to `nest start --watch`), builds `GeneratePlaylistUseCase` on top
of the real adapters, and replaces the axios transport with a guard that counts
and times every outbound request.

## Scenarios

Run once each, in this order, 60 seconds apart. Defined in `scenarios.cjs`.

| Id | Request | Tracks |
| --- | --- | ---: |
| `discover-track` | Discover from "Dreams" by Fleetwood Mac (canary) | 10 |
| `discover-artist` | Discover from Radiohead | 10 |
| `artist-mix` | Led Zeppelin, Muddy Waters, Etta James, 10 per artist | 30 |
| `genre-mix` | jazz, soul, funk, 16 per genre | 48 |

All use popularity `balanced`, order `random`, no selection filters, no
exclusions and no target duration. The market is `SPOTIFY_CATALOG_MARKET`.

Each scenario gets a new in-memory cache. Seed IDs are looked up first, in a
separate cache, so the measured generation starts cold. Those lookups and the
app token request count against the budget but not against the scenario's
generation metrics.

## Running it

Validate the safety properties first. This uses simulated providers, needs no
credentials and takes a little over a minute:

```bash
node --test --test-concurrency=1 scripts/generation-benchmark/safety.test.cjs
```

With `REDIS_TEST_URL` set it also checks the live wiring against that Redis, in
database 15, still with simulated providers.

Then, from the repository root:

```bash
node --env-file=apps/api/.env scripts/generation-benchmark/run.cjs \
  --confirm-live --out ../melofuse-perf/results/<run-name>
```

`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `LASTFM_API_KEY` and `REDIS_URL`
must be set. `--out` must be outside the repository and must not already contain
a `results.json`. PostgreSQL is not used.

Last.fm calls count against the API's shared request budget in that Redis
(`melofuse:lastfm-usage:*`), with its ceilings, pacing and cooldowns. If Redis
does not answer, nothing is sent to either provider; there is no in-memory
substitute for a live run. **The budget is only shared with processes on the
same Redis:** a local run does not see the counters of a deployed API that uses
the same Last.fm account.

## Stop conditions

- 175 Spotify requests (including the token endpoint and retries) or 40 Last.fm
  requests. The limits can be lowered in code, not raised.
- The first 429 from either provider, or Last.fm error 29.
- The second 5xx response, counted across both providers.
- A request to any other host, which includes every AI provider.
- A canary that does not succeed, or a seed lookup that fails.

These caps are per process. Starting a second run starts new caps, against the
same Spotify application quota; the Last.fm budget in Redis carries over.

## Reading `results.json`

- `wallMs`: duration of `GeneratePlaylistUseCase.execute`, without HTTP layer.
- `networkBusyMs`: time with at least one request in flight.
- `nonNetworkMs`: the remainder, dominated by the 400 ms Spotify request gap.
- `p50Ms`, `p90Ms`: nearest-rank, over network time only. With fewer than ~10
  requests, p90 is close to or equal to the maximum.
- `requests` is counted by the guard; `productRequests`, `retries`, cache
  counters and `productErrors` come from the `generation.metrics` log line.
- `trackResolution.matchRate`: share of `resolveTrack` calls that returned a
  track. It says nothing about whether the track was the right one.

The report holds no credentials, tokens, seed IDs, names or tracks. Product log
lines other than `generation.metrics` are discarded.

## Comparing against a baseline

Results are never committed. Keep each run in its own directory outside the
repository, with its `results.json` and any written analysis. The reference
baseline is `baseline-post-gp1`, measured on product commit
`63676b7a08c928972a1663cc97812783c979bb3d`; its report lives next to its results.

For two runs to be comparable:

1. Run all four scenarios, unmodified, with the same `SPOTIFY_CATALOG_MARKET`
   and Node major version.
2. Measure a commit with no local changes under `apps/` or `packages/`
   (`meta.commit` and `meta.productTreeClean` record both).
3. Keep other traffic off the same Spotify application while the run lasts.
4. Check that `stopReason` is `null` and every scenario has outcome `success`.
   An interrupted run is not a baseline.

Then compare, per scenario and in this order:

1. `obtainedTracks` against `requestedTracks`. Fewer requests for a shorter
   playlist is not an improvement.
2. `providers.*.requests`, the primary signal.
3. `trackResolution.matchRate`.
4. `wallMs`, then `p50Ms` and `p90Ms`. Latency depends on the network and the
   providers, and a single run per scenario is a small sample.

Changing a scenario, its parameters or what a metric means breaks comparability
with earlier runs. Record a new baseline when that happens. The pacing of
Last.fm at 5 requests per second is part of `wallMs`, so runs from before it are
not comparable.
