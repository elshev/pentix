## Context

The rail in `apps/pentix-web/src/games/pentix/RightPanel.tsx` renders every selected demo board into `.demo-rail__grid`. `App.css` gives that grid four columns of `--demo-slot-width`. It reserves the same four-slot width in `--rail-width`. One board and twelve boards therefore use the same small mino (`11px` at desktop).

`defaultDemoEngineIds()` in `packages/pentix-core/src/demo-engines/index.ts` fills one engine per provider and then fills up to `MAX_SELECTED_DEMO_ENGINE_COUNT` (`12`). A fresh page therefore starts with twelve boards.

`SelectDemoEnginesDialog.tsx` consumes `availableEngineGroups()` from `engineChoice.ts`. It renders a provider heading per group, an inline description per row, and a `Slot N` label for every checked engine. The list already sits in `.engine-choice__scroll`, but the card gives no explicit height track, so the scroll region may not shrink to the viewport as intended.

The proposal changes the default count, the rail column count, the mino size, and the chooser row. The game reducer, session behavior, replay, and settings schema stay as they are.

## Goals / Non-Goals

**Goals:**

- Start a fresh page with four provider-diverse rail engines.
- Lay out one to nine boards in three columns. One to six boards use at most two rows, and seven to nine use three rows. Ten to twelve boards keep the existing four-column wall.
- Make three-column boards larger while keeping the rail's outer width and the main board's position unchanged.
- Keep every rail row between the panel toggle and the bottom of the measured main board column.
- Make the chooser a flat, scannable list: checkbox, engine name, and an information hint.
- Make the chooser body scroll whenever its rows exceed the viewport height.
- Keep the persisted selection, twelve-id maximum, checked order, and live-rail rebuild unchanged.

**Non-Goals:**

- Change the settings schema, its validation, the reducer's `setDemoEngines` behavior, or the replay import.
- Change the main board, `delphi5`, the attract demo, or the double-click swap.
- Give the rail a scrollbar or clamp its height.
- Add provider labels to the chooser or remove the provider field from the engine contract.
- Re-sort stored selections. A user who already stored twelve engines keeps twelve.

## Decisions

### D1. Stop the default selection at four engines

Add `DEFAULT_DEMO_ENGINE_COUNT = 4` beside `MAX_SELECTED_DEMO_ENGINE_COUNT`. `defaultIdsForRegistry()` keeps the existing two-pass rule — one engine per provider first, then catalog order — and slices at `DEFAULT_DEMO_ENGINE_COUNT` instead of the maximum. `MAX_SELECTED_DEMO_ENGINE_COUNT` stays `12` for the stored selection, the chooser limit, normalization, and server validation.

With the built-in catalog the default becomes:

1. `claude-opus-5-5-extra` (`Anthropic`)
2. `deepseek-v4-flash-1107-max` (`DeepSeek`)
3. `glm-5-3-flash-extra` (`Zhipu AI`)
4. `minimax-m3-1-flash-extra` (`MiniMax`)

`DEFAULT_USER_SETTINGS.game.demoEngines` follows because it already calls `defaultDemoEngineIds()`. An absent stored field therefore hydrates to four boards. A stored list of any length from zero to twelve is left alone.

*Alternative considered:* hard-code four ids in `DEFAULT_USER_SETTINGS`. Rejected because the catalog would then need a second edit to change the default, which is the same reason the provider-diverse helper exists.

### D2. Derive the rail layout from the board count

Add two pure helpers in their own `demoRailLayout.ts` module beside `engineChoice.ts`:

```ts
export function demoRailColumnCount(boardCount: number): 1 | 2 | 3 | 4 {
  if (boardCount === 0) {
    return 4
  }
  if (boardCount <= 2) {
    return boardCount === 1 ? 1 : 2
  }
  if (boardCount <= 4) {
    return 2
  }
  return boardCount <= 9 ? 3 : 4
}

export function demoRailRowCount(boardCount: number): 1 | 2 | 3 {
  if (boardCount === 0) {
    return 1
  }
  return Math.min(3, Math.ceil(boardCount / demoRailColumnCount(boardCount)))
}
```

The buckets are one board at `1 × 1`, two boards at `2 × 1`, three to four at `2 × 2`, five to six at `3 × 2`, and seven to nine at `3 × 3`. Ten to twelve boards use `4 × 3`. A four-board rail therefore uses two columns instead of an uneven `3 + 1` row. The extra column height lets those four boards grow. Zero boards keep the four-column class because no card renders.

`RightPanel` reads the helpers from `demoBoards.length` and sets `data-column-count` and `data-row-count` on `.demo-rail__grid`. The CSS selects the template by those attributes.

*Alternative considered:* keep three columns for four boards. Rejected because the second row holds one board, and the three-column width fixes the mino at `15px` while the main column leaves about `173px` of unused height. *Alternative considered:* compute the layout inline in JSX. Rejected because the buckets are a pure, unit-testable rule.

### D3. Fit the mino to the rail width and the main-column height

The rail's outer width stays `--rail-width` (four slots plus three gaps) so the right panel does not resize between `Demo boards` and `High scores`, and the main board never moves. Each column count takes an equal share of that width:

```css
--demo-cell-size-by-width: calc(
  (
      (
          var(--rail-width) -
            (var(--demo-rail-column-count, 4) - 1) * var(--demo-rail-gap)
        ) /
        var(--demo-rail-column-count, 4) - 31px
    ) /
    12
);
```

The width mino is not enough. Nine boards in three rows were taller than the main board column, and the third row fell below it. `Game.tsx` already measures the main column and writes `--board-height`. The grid also reads that value and the row count:

```css
--demo-cell-size-by-height: calc(
  (
      var(--board-height, 60rem) - 2.66rem -
        (var(--demo-rail-row-count, 2) - 1) * 0.6rem -
        var(--demo-rail-row-count, 2) * 4.86rem
    ) /
    (var(--demo-rail-row-count, 2) * 22)
);
```

`2.66rem` is the panel toggle plus the panel gap. `4.86rem` is each card's header, statistics, card gaps, card padding, board padding, and border. The board itself is `22` cell rows plus `21` cell gaps. The final cell size is the smallest of the width mino, the height mino, and `--demo-cell-size-max` (`26px`). It is rounded down to a whole pixel and floored at `4px`. The slot width is then recomputed from that cell size.

At desktop, four boards compute a height mino of `18px`, six boards keep the `15px` width mino, and nine boards compute `11px`. The two-row layouts therefore read larger than the three-row layouts. A single board stops at the `26px` cap so it never outgrows the main board.

Below `480px` the existing two-column override still wins: the grid sets `--demo-rail-column-count: 2` and uses `repeat(2, var(--demo-slot-width))`. The two-slot rail width then produces the same `6px` mino.

*Alternative considered:* shrink `--rail-width` for fewer columns. Rejected because the high-score table shares that width and would jump when the selection changes. *Alternative considered:* `1fr` columns with a fixed mino. Rejected because the board width comes from the stored 12 columns and the mino, not from the card. A stretched card would leave the board off-center or clipped. *Alternative considered:* let the rail grow taller than the main column. Rejected because the third row of nine boards then fell below the column. *Alternative considered:* keep one mino for every count. Rejected because four boards then left both the right and bottom rail space unused.

### D4. Flatten the chooser data

Replace `ProviderGroup` and `availableEngineGroups()` with `availableEngines(): readonly DemoEngineSummary[]`, returning the summaries whose ids are selectable, in catalog order. This is the same set the chooser already showed, without the grouping map. `toggleEngineSelection()` and `MAX_SELECTED_DEMO_ENGINE_COUNT` do not change.

*Alternative considered:* keep `availableEngineGroups()` and flatten in the dialog. Rejected because nothing else uses the groups and an unused grouping API would invite the old layout back.

### D5. One chooser row: checkbox, name, info icon

Each row is a `label` that holds a checkbox, the engine name, and an `i` info icon. The info icon cancels the label click, so it shows the hint without changing the check. The provider text, the inline description, and the `Slot N` label are removed. The info icon carries the description as its native hint and its accessible description:

```tsx
<span
  className="engine-choice__info"
  role="img"
  tabIndex={0}
  title={engine.description}
  aria-label={`About ${engine.name}`}
  aria-description={engine.description}
>
  i
</span>
```

The checked order still applies to the rail, so the row can drop its slot label without losing the order rule. The hint stays inside the existing scroll container because the browser paints a native tooltip outside the scroll box. A custom absolutely positioned panel would be clipped by `overflow-y: auto`.

*Alternative considered:* reuse the card's `demo-board__about` hover panel. Rejected because the chooser scrolls and would clip the panel at the first and last rows. *Alternative considered:* show the description as a second line under the name. Rejected because the request explicitly removes the description from the row.

### D6. Make the chooser body the only scroll area

`engine-choice__card` becomes a grid with rows `auto auto minmax(0, 1fr)`. The header and hint keep their size, and the list takes the remaining height. `.engine-choice__scroll` keeps `overflow-y: auto; min-height: 0`. The card keeps `max-height: calc(100vh - 2rem)`. When all rows fit, the list keeps its natural height. When they do not, only the list scrolls. The `Apply` and `Cancel` buttons stay visible above the list.

*Alternative considered:* put `overflow-y: auto` on the whole card. Rejected because the actions would scroll out of reach before the list.

### D7. Keep the selection flow unchanged

Opening, checking, applying, cancelling, the twelve-check disable rule, and the live-rail rebuild are untouched. Only the presentation and the default count change.

```mermaid
sequenceDiagram
  actor P as Player
  participant D as Engine dialog
  participant R as Game reducer
  participant Pnl as Right panel
  P->>D: Open Engines
  D->>D: availableEngines() in catalog order
  D->>D: Check or uncheck rows, info icon shows the description
  P->>D: Apply
  D->>R: setDemoEngines(checked ids)
  R->>R: Normalize and rebuild the rail
  R->>Pnl: New demoBoards
  Pnl->>Pnl: demoRailColumnCount(boardCount) selects 3 or 4 columns
  Pnl->>Pnl: Scoped wide mino applies to three columns
```

## Risks / Trade-offs

- The height formula bakes in the panel toggle and each card's text chrome. A font or padding change would make the rail miss the column bottom. Mitigation: the constants sit beside the formula in one block, and a browser check covers four and nine boards.
- Three-wide slots leave up to `32.6px` of slack at the right of a fixed-width rail. Mitigation: use whole-pixel minos and accept the slack rather than blur the grid or move the shared panel width.
- The 3-column mino table can drift if the four-column breakpoints change. Mitigation: both values live beside each other in `:root`, and each breakpoint states both sizes.
- A native `title` hint does not open on keyboard focus in every browser. Mitigation: `aria-description` carries the engine description to assistive technology, and the row remains a normal checkbox for keyboard use.
- A user with a stored twelve-engine selection keeps twelve boards. Mitigation: that is the requested stored-selection behavior. Only users without a stored list see four.
- `defaultDemoEngineIds()` also feeds `DEFAULT_USER_SETTINGS`, so the server's effective default document changes with the core package. Mitigation: the server checks only on write. The field is optional, and the change adds no schema rule.

## Migration Plan

1. Publish the core change with the four-engine default. The stored settings shape and the twelve-id maximum are unchanged, so the web client and server can deploy in any order.
2. Publish the web client. An absent `game.demoEngines` hydrates to four boards. A stored list keeps its value and therefore its board count and rail layout.
3. No database migration and no settings rewrite. The `user_settings.settings` JSON stays valid.
4. Rollback: restore the twelve-engine default, the grouped chooser rows, and the four-column-only rail CSS. Stored selections need no change, because zero to twelve ids remain valid.

## Open Questions

None. The count buckets, the default count, the grouped-versus-flat chooser, and the removal of the slot label are all stated in the request.
