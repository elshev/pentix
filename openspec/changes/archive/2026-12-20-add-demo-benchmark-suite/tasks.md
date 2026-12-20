## 1. Frozen suite data

- [x] 1.1 Create `benchmarks/demo-engine/suite.json` with `version` `1` and `20` cases `case-01` to `case-20`. Generate each case once from a fixed-seed script with `100` random catalog piece ids and one `seedColumn` from `0` to `9`. Commit the file and keep no generator command.

## 2. Core benchmark module

- [x] 2.1 Add `packages/pentix-core/src/demo-benchmark.ts` with the constants `DEMO_BENCHMARK_CASE_COUNT` (`20`), `DEMO_BENCHMARK_PIECE_COUNT` (`100`), `DEMO_BENCHMARK_SUITE_VERSION` (`1`), `DEMO_BENCHMARK_MIN_SEED_COLUMN` (`0`), and `DEMO_BENCHMARK_MAX_SEED_COLUMN` (`9`), plus the `DemoBenchmarkSuite`, `DemoBenchmarkCase`, `DemoBenchmarkRow`, and `DemoBenchmarkResult` types.
- [x] 2.2 Add `validateDemoBenchmarkSuite(value)` that answers the frozen suite and throws on a broken rule. The rules cover a wrong version, a wrong case count, a repeated case id, and a wrong piece count. They also cover an unknown piece id and a seed column outside `0` to `9`.
- [x] 2.3 Add `runDemoBenchmarkCase(engine, benchmarkCase, clock?)`. Build one `PentixGame` with a selector that replays the case ids and repeats the last id after the list ends. Start one `createDemoSession` at `DEFAULT_DEMO_STARTING_LEVEL` with the case `seedColumn`. Advance `advanceDemoPlayback` until `done` or until `statistics.blocks` reaches the case piece count.
- [x] 2.4 Add `runDemoBenchmarkSuite(engine, suite, clock?)` that answers the rows in suite order and the totals `totalScore`, `totalClearedLineCount`, `totalPlacedPieceCount`, and `totalPlanTimeMs`.
- [x] 2.5 Add `formatDemoBenchmarkTitle({ date, branch, comment })`, `formatDemoBenchmarkHeader(engine)`, and `formatDemoBenchmarkEntry(title, result)` with the exact header, heading, table, and `Total` row from the design. Round `planTimeMs` to three decimals.
- [x] 2.6 Export the module's values and types from `packages/pentix-core/src/index.ts` in one value export block and one type export block next to the other demo exports.

## 3. Runner script

- [x] 3.1 Add `scripts/demo-benchmark.mjs`. Parse `--engine-dir <path>`, `--branch <name>`, `--comment <text>`, `--date <YYYY-MM-DD>`, and `--help`. Export the pure helpers `parseArguments`, `commentFromSubject`, and `resolveTitleFacts`. Run `main()` only when Node started the file, as `cli-entry.ts` does.
- [x] 3.2 Resolve the engines from `demoEngineRegistry` or from every `*-demo-engine.js` file of `--engine-dir` with `import(pathToFileURL(file))`. Read and validate `benchmarks/demo-engine/suite.json` from the repository root of the script.
- [x] 3.3 Read the branch with `git branch --show-current` and the tip subject with `git log -1 --format=%s`. Build the date from the core datetime helpers, then the title. Append one section to `benchmarks/demo-engine/<engine-id>.md` with `appendFileSync`, and write the engine header first when the file is absent.
- [x] 3.4 Add the `benchmark:demo` entry to `package.json`. It builds the core, then runs `node scripts/demo-benchmark.mjs`.

## 4. Tests

- [x] 4.1 In `tests/pentix-core.test.mjs`, add tests that read `benchmarks/demo-engine/suite.json`. The tests assert `20` cases, `100` ids per case, the case ids `case-01` to `case-20`, valid catalog ids, and seed columns from `0` to `9`.
- [x] 4.2 Add validator tests for a wrong version, a wrong case count, and a repeated case id. Add tests for a short piece list, an unknown piece id, a non-integer piece id, and a seed column outside the range.
- [x] 4.3 Add case-runner tests with a small stub engine and an ASCII board. Cover a full `100`-piece case, a game over before the end, unchanged engine inputs, and two equal rows for a deterministic engine.
- [x] 4.4 Add tests for the totals and the markdown entry text. Cover the `Total` row, the title builder, and `commentFromSubject` with a matching prefix, another task key, and a bare subject.
- [x] 4.5 Run `npm run build:core`, `npm test`, and `npm run lint`. All three commands must pass.

## 5. Documentation

- [x] 5.1 Add the `demo-engine-benchmark` section to `README.md`: the suite file, the result folder, the command, the title form, and the `--engine-dir` option. Add the `benchmarks/` folder to the repository layout.
- [x] 5.2 Add the benchmark terms to `GLOSSARY.md`: benchmark suite, benchmark case, benchmark result file, and benchmark entry. Name the code identifiers and the words to avoid for each term.
- [x] 5.3 Run the STE linter on the change folder and the changed documents. Fix every new hard violation.

## 6. Previous branch runs

- [x] 6.1 Add one worktree per branch: `git worktree add ..\pentix-wt-PEN-69 origin/PEN-69` and `git worktree add ..\pentix-wt-PEN-70 origin/PEN-70`. Link `node_modules` with a junction in each worktree and run `npm run build:core` there.
- [x] 6.2 Run `node scripts/demo-benchmark.mjs --engine-dir ..\pentix-wt-PEN-69\packages\pentix-core\dist\demo-engines --branch PEN-69 --comment add-demo-analysis-copy` and the same command for `PEN-70` with `--comment refactor-pentix-branch-rules`. Assert one new section in each engine result file.
- [x] 6.3 Delete the linked `node_modules` junction first. Then delete both worktrees with `git worktree remove`.
- [x] 6.4 Commit the suite, the core module, the script, the tests, the documents, and the new result entries.
