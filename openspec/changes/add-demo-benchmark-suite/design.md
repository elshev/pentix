## Context

Demo engines change often, and `POST /v1/demo-runs` draws random pieces and random seeds. Two runs of the same branch differ, so the team cannot compare two branches. The repository also has no committed input data for a comparison.

`pentix-core` already exports the pieces a benchmark needs. `createPentixGame` accepts a `selectPieceId` selector, so a game can replay a fixed piece list. `createDemoSession` seeds the demo mino at one column and opens the session at one level. `createDemoPlayback` and `advanceDemoPlayback` play that session headless with a `DemoEngine`. The playback records `plans`, `planTimeMs`, and the session statistics.

`.gitignore` lists `data/`, because that folder holds local SQLite files. Committed benchmark data needs another folder.

## Goals / Non-Goals

**Goals:**

- Commit one frozen suite of `20` cases of `100` piece ids.
- Play every case with one demo engine through the existing demo playback.
- Append one dated markdown entry per run to one result file per engine.
- Build the entry title from the run date, the branch name, and the branch comment.
- Measure the `PEN-69` and `PEN-70` branches without a switch of the working tree.

**Non-Goals:**

- No HTTP route, no storage table, and no browser UI.
- No comparison table, chart, or automatic ranking between entries.
- No CI job and no git hook.
- No change to `POST /v1/demo-runs` and no change to any engine.

## Decisions

### D1. Commit the suite and the results under `benchmarks/demo-engine/`

The folder holds `suite.json` and one `<engine-id>.md` file per engine. The repository ignores `data/`, so the suite cannot live there. The engine id is the file-name token that the engine module already uses. It is lowercase kebab-case, so it needs no escaping. `benchmarks/demo-engine/pentix.md` is the result file of the `pentix` engine.

### D2. Freeze one suite file with `20` cases of `100` pieces

The suite has this shape:

```json
{
  "version": 1,
  "cases": [
    {
      "id": "case-01",
      "seedColumn": 3,
      "pieceIds": [4, 0, 19, "..."]
    }
  ]
}
```

`case-01` to `case-20` are the case ids. Each case holds `100` valid catalog piece ids and one `seedColumn` from `0` to `9`. A case keeps its seed column, so the opening mino sits at a fixed column in every run. The column varies by case, as the browser demo varies it.

The implementer generates the file one time from a fixed-seed generator, then commits it. The repository keeps no generator command. A regeneration is a deliberate file edit, and a test guards the file shape and every piece id. The repository rejects runtime generation, because a Node.js random change would silently change the suite and break the comparison.

### D3. Play one case with the existing demo playback

`runDemoBenchmarkCase(engine, benchmarkCase)` builds one `PentixGame` with a selector that returns the case ids in order and repeats the last id after the list ends. The game needs that extra id after the hundredth lock, and that spawn never lands. A fresh `createDemoSession` then starts at `DEFAULT_DEMO_STARTING_LEVEL` with the case seed column. `advanceDemoPlayback` runs until the session ends or until `statistics.blocks` reaches the case piece count.

The row holds `caseId`, `score`, `clearedLineCount`, `placedPieceCount`, and `planTimeMs`. A case that ends at game over keeps its reached counts. A benchmark therefore reports the same failure that the browser demo shows.

### D4. Put the pure benchmark logic in `pentix-core` and the file and git work in the script

`packages/pentix-core/src/demo-benchmark.ts` exports these functions:

- `validateDemoBenchmarkSuite(value)` answers the frozen suite or throws.
- `runDemoBenchmarkCase(engine, benchmarkCase, clock?)` answers one row.
- `runDemoBenchmarkSuite(engine, suite, clock?)` answers the rows and the totals.
- `formatDemoBenchmarkTitle({ date, branch, comment })` answers `2026-12-20 - PEN-70. refactor-pentix-branch-rules`.
- `formatDemoBenchmarkHeader(engine)` answers the file header `# Demo engine: <name> (<id>)`.
- `formatDemoBenchmarkEntry(title, result)` answers one markdown section.

The totals hold `totalScore`, `totalClearedLineCount`, `totalPlacedPieceCount`, and `totalPlanTimeMs`. Every count-valued name ends with `Count`, as the repository rule requires.

`scripts/demo-benchmark.mjs` reads the arguments and the suite file. It resolves the engines and the title facts, calls the core functions, and appends the entry to the result file. The module exports its pure helpers and runs `main()` only when Node started that file, as `cli-entry.ts` does. Unit tests cover the core functions, and the script stays thin.

### D5. Select engines from the registry or from a build folder

By default the runner plays every engine in `demoEngineRegistry`. The `--engine-dir <path>` option loads every `*-demo-engine.js` module in one folder instead. This option lets the new runner play the engines of an older branch, because each engine is one pure module with `id`, `name`, `provider`, `description`, and `plan`. The runner needs only the older engine module, not the older `pentix-core`.

The alternative was a runner that runs inside the old branch. That runner could not use the new core module and would duplicate the play and format rules. The folder option keeps one runner for every branch.

### D6. Append one section per run and never rewrite an old section

The runner creates the result file with the title `# Demo engine: <name> (<engine-id>)` when the file is absent. It then appends one section:

```markdown
## 2026-12-20 - PEN-70. refactor-pentix-branch-rules

| Case | Score | Lines | Pieces | Plan time ms |
| --- | --- | --- | --- | --- |
| case-01 | 1234 | 5 | 100 | 12.345 |
| Total | 23456 | 95 | 2000 | 234.567 |
```

The section starts after one empty line and uses `\n` line endings. An existing section stays byte for byte the same. A new entry goes at the end of the file.

### D7. Build the title from the UTC date, the branch, and the comment

The date is the UTC date part of the run instant, in `YYYY-MM-DD` form. The branch is the output of `git branch --show-current`. The comment is the tip commit subject with a leading `<branch>. ` or `<branch> ` removed. A subject that starts with another task key stays whole.

The runner accepts three overrides. `--branch <name>` replaces the branch. `--comment <text>` replaces the comment. `--date <YYYY-MM-DD>` replaces the date. These options let one worktree write an entry for another branch. The title always takes the form `<date> - <branch>. <comment>`.

### D8. Measure the two previous branches from git worktrees

The old-branch run uses these steps:

1. `git worktree add <folder> origin/PEN-69` adds a clean checkout of that branch.
2. A junction links `<folder>\node_modules` to the repository `node_modules`, so the build tools exist.
3. `npm run build:core` in that worktree builds the old `pentix-core`.
4. `node scripts/demo-benchmark.mjs --engine-dir <folder>\packages\pentix-core\dist\demo-engines --branch PEN-69 --comment add-demo-analysis-copy` runs the new runner against the old engines.
5. `git worktree remove <folder>` drops the checkout after the runs.

The runner writes to the `benchmarks` folder of its own repository, so all entries land in one place. `PEN-69` and `PEN-70` differ in `pentix-demo-engine.ts`, `pentix-demo-engine-metrics.ts`, and `demo-engine-toolkit.ts`. Every other engine has the same code on both branches.

```text
User            demo-benchmark.mjs        pentix-core        result file
 |                      |                      |                  |
 |-- npm run benchmark->|                      |                  |
 |                      |-- read suite.json -->| validate         |
 |                      |                      |                  |
 |                      |-- for each case: --->| run case         |
 |                      |                      | (demo playback)  |
 |                      |<-- rows and totals --|                  |
 |                      |-- format entry ----->|                  |
 |                      |<-- markdown ---------|                  |
 |                      |-- append section ----------------------->|
```

## Risks / Trade-offs

- Random engine scores vary across runs, because `random` and `pentix` pick among ties at random. The spec names this limit. A deterministic comparison holds for engines with no internal random draw, and `planTimeMs` always varies.
- The result files grow with every run. The section format stays small: one table row per case and one total row.
- An engine added later has no entry until someone runs the suite for it. The runner creates the file on the first run.
- A worktree build needs the shared `node_modules` junction. A failed junction fails the build at once, so the task detects it.
- The suite is not reproducible from a seed command. The committed file and its test are the single source of truth.

## Migration Plan

No stored data and no API change, so the work needs no migration. The rollback plan drops the new core module, the script, the `benchmarks` folder, and the npm command. It also drops the core exports and the tests.

