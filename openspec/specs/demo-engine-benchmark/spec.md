# demo-engine-benchmark Specification

## Purpose
Define the frozen demo-engine benchmark suite and the runner that plays it against demo engines. Define the one result file per engine and its dated entries.

## Requirements
### Requirement: The benchmark suite is one frozen file of thirty-two cases

The repository SHALL hold one committed suite at `benchmarks/demo-engine/suite.json`. The suite SHALL hold `version` `1` and a `cases` list of exactly `32` cases. Each case SHALL hold an `id` from `case-01` to `case-32`, a `seedColumn` integer from `0` to `9`, and a `pieceIds` list of exactly `100` catalog piece ids. A case SHALL keep its `id` and its `pieceIds` unchanged, and no command SHALL regenerate the suite.

#### Scenario: The committed suite holds the stated shape

- **WHEN** a reader parses `benchmarks/demo-engine/suite.json`
- **THEN** `version` is `1`, `cases` holds `32` entries, and every entry holds `100` valid catalog piece ids and one `seedColumn` from `0` to `9`

#### Scenario: The validator rejects a suite outside the shape

- **WHEN** `validateDemoBenchmarkSuite` reads a suite with wrong case count, wrong piece count, a repeated case id, a non-integer piece id, or a seed column outside `0` to `9`
- **THEN** the call throws an error that names the broken rule

### Requirement: One case plays one engine through the demo playback

`runDemoBenchmarkCase` SHALL create one `PentixGame` whose `selectPieceId` returns the case piece ids in order and repeats the last id when the list ends. It SHALL create one demo session at `DEFAULT_DEMO_STARTING_LEVEL` with the case `seedColumn`. It SHALL advance the shared demo playback until the session ends or until the placed-piece count reaches the case piece count. The row SHALL carry `caseId`, `score`, `clearedLineCount`, `placedPieceCount`, and `planTimeMs`.

#### Scenario: A case reaches all one hundred pieces

- **WHEN** the engine keeps the session active through the hundredth lock
- **THEN** the row reports `placedPieceCount` `100` and holds the statistics score and cleared-line count of that session

#### Scenario: A case ends at game over before the hundredth piece

- **WHEN** the session reaches `game-over` before the hundredth lock
- **THEN** the row reports the reached `placedPieceCount`, score, and cleared-line count and the playback stops

#### Scenario: Two runs of one case match for a deterministic engine

- **WHEN** a test calls `runDemoBenchmarkCase` twice with one case and an engine that draws no random value
- **THEN** both rows hold the same score, cleared-line count, and placed-piece count

### Requirement: The suite result holds one row per case and one total row

`runDemoBenchmarkSuite` SHALL answer the case rows in suite order and one totals entry. The totals SHALL hold `totalScore`, `totalClearedLineCount`, `totalPlacedPieceCount`, and `totalPlanTimeMs`, and each total SHALL be the sum over the case rows.

#### Scenario: Totals sum every case row

- **WHEN** a run of the suite finishes with `32` rows
- **THEN** each total equals the sum of the matching row field over the `32` rows

### Requirement: One result file per engine collects the entries of every run

Each engine SHALL own one markdown file at `benchmarks/demo-engine/<engine-id>.md`. A run SHALL create the file with the header `# Demo engine: <name> (<engine-id>)` when the file is absent. A run SHALL append one section at the end of the file and SHALL NOT change an existing byte. The section SHALL follow the header with one empty line, then the entry title as a `##` heading, one empty line, and one table. The table SHALL hold one row per case in suite order and one final `Total` row. The file SHALL use `\n` line endings.

#### Scenario: The first run creates the result file

- **WHEN** the runner runs the suite for an engine with no result file
- **THEN** the file holds the engine header and one section with `32` case rows and one `Total` row

#### Scenario: A later run appends a section

- **WHEN** the runner runs the suite for an engine whose result file already holds one section
- **THEN** the earlier section stays unchanged byte for byte and the new section follows it

### Requirement: The entry title names the date, the branch, and the branch comment

`formatDemoBenchmarkTitle` SHALL answer `<date> - <branch>. <comment>`. The date SHALL be the UTC date of the run in `YYYY-MM-DD` form. The branch SHALL be the current branch name. The comment SHALL be the tip commit subject with a leading `<branch>. ` or `<branch> ` removed, and a subject that starts with another task key SHALL stay whole.

#### Scenario: A branch whose tip commit names the branch

- **WHEN** the date is `2026-12-20`, the branch is `PEN-70`, and the tip subject is `PEN-70. refactor-pentix-branch-rules`
- **THEN** the title is `2026-12-20 - PEN-70. refactor-pentix-branch-rules`

#### Scenario: An option overrides one title part

- **WHEN** the run passes `--branch PEN-69`, `--comment add-demo-analysis-copy`, or `--date 2026-12-20`
- **THEN** the title takes the passed value for that part and the other parts as before

### Requirement: The benchmark command plays every selected engine

The runner SHALL exist at `scripts/demo-benchmark.mjs` and SHALL run through the npm command `npm run benchmark:demo`. Without an engine option, the runner SHALL play every engine in `demoEngineRegistry`. With `--engine-dir <path>`, the runner SHALL play every `*-demo-engine.js` module of that folder and SHALL answer one result file per engine id.

#### Scenario: The default run covers every registered engine

- **WHEN** the user runs `npm run benchmark:demo` with no option
- **THEN** the runner plays the suite once for every engine of `demoEngineRegistry` and appends one entry to each engine result file

#### Scenario: The engine folder option plays engines of an older build

- **WHEN** the user runs the runner with `--engine-dir` that names a built `demo-engines` folder of another branch
- **THEN** the runner plays the suite with each engine module of that folder and appends the entries to the result files of this repository

