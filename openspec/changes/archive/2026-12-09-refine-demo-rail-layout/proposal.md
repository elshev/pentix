## Why

The rail always reserves a four-column, three-row wall, so four boards look as small as twelve and leave most of the rail empty. The default selection also fills all twelve slots, which makes a fresh page dense before the player chooses anything. The `Engines` chooser repeats the rail's information: provider groups, full descriptions, and slot numbers make thirteen engines hard to scan inside the viewport.

## What Changes

- Change the default demo-engine selection from up to twelve engines to four engines. The default still prefers one engine per provider, and the twelve-engine maximum stays.
- Size the rail from the number of selected engines:
  - `1` board: `1` row by `1` column.
  - `2` boards: `1` row by `2` columns.
  - `3`-`4` boards: `2` rows by `2` columns.
  - `5`-`6` boards: `2` rows by `3` columns.
  - `7`-`9` boards: `3` rows by `3` columns.
  - `10`-`12` boards: `3` rows by `4` columns, as today.
- Enlarge the demo boards to fill the rail. The mino uses the largest whole-pixel size that keeps the column count inside the rail width and the row count inside the measured main-column height. Four boards therefore use a `2 × 2` wall and larger cells instead of an uneven `3 + 1` row.
- Rework the `Engines` chooser:
  - Remove the provider grouping.
  - Render one row per available engine, in catalog order.
  - Show a checkbox, the engine name, and an `i` info icon that reveals the description as a hint.
  - Remove the inline description and the `Slot` label.
  - Keep the apply, cancel, checked-order, and twelve-check limit rules.
  - Scroll the engine list when it does not fit the view height.
- Update the tests and the documentation for the four-engine default, the count-driven rail layout, and the flat chooser.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `demo-engine-selection`: the default selection stops at four engines. The chooser renders a flat list with no provider grouping, no inline description, and no slot label. It has an info hint and a viewport-height scroll area.
- `demo-boards`: the rail grid chooses three or four columns from the board count and sizes the three-column boards larger.
- `repository-documentation`: the documented default selection, rail layout, and chooser presentation follow the new behavior.

## Impact

- `packages/pentix-core/src/demo-engines/index.ts` (default count and helper output) and `packages/pentix-core/src/index.ts` (export of the default count).
- `apps/pentix-web/src/games/pentix/engineChoice.ts`, `SelectDemoEnginesDialog.tsx`, `RightPanel.tsx`, and `App.css`.
- `tests/pentix-core.test.mjs`, `tests/pentix-web.test.mjs`, and any server or database assertion that reads `defaultDemoEngineIds()`.
- `README.md`, `docs/foundation.md`, and `GLOSSARY.md`.

Rollback: restore the twelve-engine default in `pentix-core`, restore the four-column rail CSS and grouped chooser rows, and revert the matching tests and documentation. A stored `game.demoEngines` list keeps its value and remains valid at either default, because the field still accepts zero to twelve ids.

Affected teams: web client, shared core, and documentation.
