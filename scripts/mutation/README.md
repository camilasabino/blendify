# Mutation testing

A mutant reintroduces one known defect. If the tests still pass with it applied, they cannot
detect that defect. `catalog.py` holds the defects worth guarding against in the API and Web;
`run.py` applies them one at a time and restores each file byte for byte.

This is a focused check, not a coverage metric. There is no score or percentage to reach, and no
pull request runs the whole catalog.

## Usage

Run from the repository root, with dependencies installed, `npm run build:contracts` and
`npm run prisma:generate -w @melofuse/api` done.

```bash
npm run mutation:check                  # every mutant still applies; runs no test
npm run mutation -- --changed           # mutants affected by the diff against origin/main
npm run mutation -- --changed HEAD~1    # or against another base
npm run mutation -- --changed --list    # show the selection and estimated time only
npm run mutation -- A01 P07             # specific mutants
npm run mutation -- --all               # whole catalog, about 50 minutes
```

`--out results.json` keeps the detail of each run, including the failing tests.

`--changed` selects a mutant when the diff touches the file it mutates or a spec file it names.
It only reports shared fakes, runner configuration and contract changes, which can affect far
more tests than it can infer: for those, run the whole catalog of the workspace.

Mutants marked `infra=True` need disposable services:

```bash
POSTGRES_TEST_URL=postgresql://USER:PASSWORD@127.0.0.1:PORT/postgres \
REDIS_TEST_URL=redis://127.0.0.1:PORT \
npm run mutation -- --changed
```

Never point them at a database or Redis that holds data you care about.

## Results

| Status | Meaning | What to do |
| --- | --- | --- |
| `killed` | A test failed because of the mutant | Nothing |
| `survived` | The whole workspace suite passed | Add or fix a test, or justify the equivalence |
| `invalid` | The mutant does not compile | Rewrite it |
| `inconclusive` | Timeouts, a broken suite or missing infrastructure | Fix the cause and rerun |
| `not_applied` | The text to replace is not there exactly once | Retarget it |

The runner first runs the selected tests without any mutant and stops if they fail. It edits
source files while it runs, so do not edit them or run a second instance in the same worktree. If
a run is killed before restoring, the next one refuses to start and prints where the originals are.

## Keeping the catalog

- A fixed regression in a high-risk area adds, in the same pull request, the regression test and a
  mutant that puts the defect back. High-risk areas are listed in
  [code conventions](../../docs/engineering/code-conventions.md#testing).
- `tests` names the specs that should catch the mutant: regular expressions on the path for the
  API, path substrings for Web. Each must match at least one spec file.
- When a refactor moves or rewrites mutated code, retarget the mutant to the same invariant.
  CI fails until it applies again.
- Remove a mutant only when its invariant changed, when another mutant already covers it, or when
  it is equivalent (no observable behavior differs). State which in the commit that removes it.
