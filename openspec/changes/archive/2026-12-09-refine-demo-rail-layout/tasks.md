## 1. Core default selection

- [x] 1.1 Add `DEFAULT_DEMO_ENGINE_COUNT = 4` beside `MAX_SELECTED_DEMO_ENGINE_COUNT` in `packages/pentix-core/src/demo-engines/index.ts`.
- [x] 1.2 Change `defaultIdsForRegistry()` to keep the provider-first pass and the catalog-order fill, then slice at `DEFAULT_DEMO_ENGINE_COUNT`. Keep `MAX_SELECTED_DEMO_ENGINE_COUNT` at `12` for `normalizeDemoEngineIds`.
- [x] 1.3 Leave `defaultDemoEngineIds()`'s signature unchanged, so `DEFAULT_USER_SETTINGS.game.demoEngines` and every caller receive four ids without another edit.
- [x] 1.4 Export `DEFAULT_DEMO_ENGINE_COUNT` from `packages/pentix-core/src/index.ts`.
- [x] 1.5 Update `tests/pentix-core.test.mjs`: the default holds four ids, names four providers, matches `claude-opus-5-5-extra`, `deepseek-v4-flash-1107-max`, `glm-5-3-flash-extra`, `minimax-m3-1-flash-extra`, and still excludes `delphi5` and `random`.
- [x] 1.6 Keep the normalization tests at the twelve-id maximum, and assert that a stored twelve-id list is not trimmed to four.
- [x] 1.7 Assert the built declaration exports `DEFAULT_DEMO_ENGINE_COUNT` and the unchanged `defaultDemoEngineIds`.

## 2. Rail layout rule

- [x] 2.1 Add `demoRailColumnCount(boardCount)` and `demoRailRowCount(boardCount)`: `1 × 1`, `2 × 1`, `2 × 2`, `3 × 2`, `3 × 3`, and `4 × 3` buckets.
- [x] 2.2 Add web tests for every column and row bucket from zero to twelve boards, including four boards at two columns and two rows.
- [x] 2.3 Pass both helpers from `RightPanel.tsx` to `.demo-rail__grid` as `data-column-count` and `data-row-count`.

## 3. Flat chooser data

- [x] 3.1 Replace `ProviderGroup` and `availableEngineGroups()` in `engineChoice.ts` with `availableEngines(): readonly DemoEngineSummary[]`, returning the selectable summaries in catalog order.
- [x] 3.2 Keep `toggleEngineSelection()` and the checked-order rule unchanged.
- [x] 3.3 Update the chooser tests to consume the flat list, assert catalog order, and assert that `delphi5` and `random` stay absent.

## 4. Chooser rows and scroll

- [x] 4.1 In `SelectDemoEnginesDialog.tsx`, render one row per `availableEngines()` entry with a checkbox, the engine name, and an `i` info icon.
- [x] 4.2 Remove the provider heading, the inline `engine.description`, and the `Slot {slot}` label from the dialog.
- [x] 4.3 Give the info icon `title={engine.description}` and an `aria-label` that names the engine and repeats the description. The hint therefore works without adding a permanent row line.
- [x] 4.4 In `App.css`, style `.engine-choice__row` as a three-part row (checkbox, name, info icon), remove the `.engine-choice__provider`, `.engine-choice__slot`, and inline-description presentation, and add `.engine-choice__info`.
- [x] 4.5 Make `.engine-choice__card` a grid with rows `auto auto minmax(0, 1fr)` and keep `max-height: calc(100vh - 2rem)`, so `.engine-choice__scroll` is the only scroll area.
- [x] 4.6 Update the chooser source test to assert `availableEngines`, the info icon's `title`, the absence of `Slot {slot}` and provider headings, and the scroll class.

## 5. Rail CSS

- [x] 5.1 Add `--demo-cell-size-max` in `:root` (`26px`), so a one-board rail never outgrows the main board.
- [x] 5.2 Add `data-column-count` and `data-row-count` selectors, so the CSS reads both counts as numbers.
- [x] 5.3 Compute `--demo-cell-size-by-width` from `--rail-width`, the column count, and the horizontal gaps.
- [x] 5.4 Compute `--demo-cell-size-by-height` from `--board-height`, the row count, and the card chrome.
- [x] 5.5 Use the smallest of the max, the width mino, and the height mino. Round it down to a whole pixel and clamp it to at least `4px`.
- [x] 5.6 Recompute `--demo-slot-width` from the fitted mino, and set `grid-template-columns: repeat(var(--demo-rail-column-count), var(--demo-slot-width))`.
- [x] 5.6a Keep the below-`480px` two-column override. Set `--demo-rail-column-count: 2` there, so the two-slot rail width produces its own six-pixel mino.
- [x] 5.7 Check that the board cards, the mini board, and the info panel inherit the scoped slot width. The `i` panel then stays inside a widened card.
- [x] 5.8 Check at desktop, `1089`, `1041`, `993`, `945`, `800`, `480`, and `360` px that no row overflows the rail and the page has no horizontal scrollbar.
- [x] 5.9 Check four and nine boards at the same viewport. Four boards use two columns and two rows. Nine boards use three columns and three rows. Both grids end above the main column bottom, and the nine-board mino is smaller.

## 6. Documentation

- [x] 6.1 Update `README.md` for the four-engine default, the count-driven three-or-four-column rail, the larger three-column boards, and the flat chooser with the info hint.
- [x] 6.2 Update `docs/foundation.md` for `DEFAULT_DEMO_ENGINE_COUNT`, the unchanged twelve-id maximum, and the rail layout helper.
- [x] 6.3 Update `GLOSSARY.md` so the default demo-engine selection names four engines, not up to twelve.

## 7. Verification

- [x] 7.1 Update every remaining test or fixture that assumes `defaultDemoEngineIds()` holds twelve ids, including the server test that builds a thirteen-id list from it.
- [x] 7.2 Run `npm run build` and fix every TypeScript error.
- [x] 7.3 Run `npm run lint` and fix every reported problem.
- [x] 7.4 Run `npm test` and show that the core, server, database, and web suites pass with exit code `0`.
