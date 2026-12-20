## Why

Demo engine work changes planning behavior often. The repository has no fixed input set for comparison. A `POST /v1/demo-runs` batch draws random pieces and random seeds, so two runs of one branch differ. The team cannot tell whether a branch change made an engine better or worse.

## What Changes

- Add one frozen benchmark suite at `benchmarks/demo-engine/suite.json`. It holds `20` cases, and each case holds `100` piece ids in play order. The repository commits the suite as data, and the suite stays unchanged after this change.
- Add one `pentix-core` benchmark module. It validates the suite, plays one case with one engine, sums the case rows, and formats one markdown entry.
- Add `scripts/demo-benchmark.mjs` and the `npm run benchmark:demo` command. The runner plays every case for each selected engine and appends one entry to the result file of that engine.
- Name each result file `benchmarks/demo-engine/<engine-id>.md`. The file collects the entries of every branch and date.
- Build the entry title from the run date, the branch name, and the branch comment. The title takes the form `2026-12-20 - PEN-70. refactor-pentix-branch-rules`. A `--comment` option replaces the comment text.
- Add tests for the suite data, the case runner, the totals, the markdown entry, and the title builder.
- Run the suite against the `PEN-69` and `PEN-70` branches in separate worktrees. Append those entries to the same result files.

## Capabilities

### New Capabilities

- `demo-engine-benchmark`: one frozen suite of `20` cases of `100` pieces. A runner plays the suite with a demo engine and appends one dated entry to one markdown result file per engine.

### Modified Capabilities

None. No existing requirement changes.

## Impact

Affected code:

- new `packages/pentix-core/src/demo-benchmark.ts` and its exports in `packages/pentix-core/src/index.ts`
- new `scripts/demo-benchmark.mjs` and the `benchmark:demo` entry in `package.json`
- new `benchmarks/demo-engine/suite.json` and one result file per engine
- `tests/pentix-core.test.mjs`, `README.md`, and `GLOSSARY.md`

Affected APIs: none. The change adds no route, no storage table, and no browser feature.

Affected teams: `pentix-core` owners and every demo-engine author. An engine author runs one command to measure a new rule against the fixed suite.

Rollback plan: delete the new core module, the script, the `benchmarks` folder, and the npm command. Delete the module exports and the tests. No stored data, route, or client code changes, so a rollback needs no migration.
