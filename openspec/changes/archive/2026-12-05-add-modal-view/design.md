## Context

The browser client holds two popups over the page. `GameHighScoreDialog`
(`apps/pentix-web/src/games/pentix/GameHighScoreDialog.tsx`) shows one game's
best results. `AuthDialog` (`apps/pentix-web/src/auth/AuthDialog.tsx`) shows the
register and login forms. Each one renders its own fixed overlay, its own card
skin, its own focus entry, and its own Escape listener. Each one repeats the
code that the other one needs.

The game listens for keys on `window`
(`apps/pentix-web/src/games/pentix/useKeyboardControls.ts`). `readGameKey` in
`apps/pentix-web/src/engine/keyMap.ts` decides each keydown from two facts: the
event target is a text field, and the caller allows the action. The caller
blocks the action only while a replay start is pending.

Opening the game dialog changes neither fact. The mapping of phase `game-over`
or `demo` turns `Enter` into `start` and `Space` into `start` or `demo`, so a
hotkey starts a session behind the dialog. That is the defect.

The authentication dialog holds the same defect. A key that lands in the name or
password field stays with the field. A key that lands on `Cancel` or the switch
link reaches the game, because the target is a button.

The popups also stack. The game-over card opens the authentication dialog, and
that dialog can open over the game dialog. Each popup closes on its own Escape
listener today, so one Escape closes both.

Facts that constrain the change:

- React is `19.2.4` and the repo holds no UI library, no router, and no focus
  trap. React itself ships no modal component.
- The client test suite runs pure-module tests in `tests/pentix-web.test.mjs`
  under `node --test`. It holds no DOM, so a rule that lives in a component does
  not get a test.
- The data file sits at `C:\db\pentix\pentix.db` and holds the tables
  `high_scores`, `game_sessions`, and `games`.
- `npm run backup:server` copies the data file to the backup directory.

## Goals / Non-Goals

**Goals:**

- One view that renders every popup, so a new popup is modal by default.
- No game key starts a game while a popup is open.
- One Escape closes one popup, the topmost one.
- One place owns focus entry, Tab containment, and focus return.
- Empty high-score and session history in the local data file.

**Non-Goals:**

- A focus trap library or a new dependency.
- A change to the in-stage overlays (`GameOverOverlay`, `ReplayOverlay`), the
  statistics drop-down (`stats-popup`), or the loading layer. They are not
  modals.
- A backdrop click that closes a popup.
- A route, a modal queue across pages, or a modal that survives a reload.
- A server endpoint, a schema change, or a shipped delete command.
- A recovery of the deleted rows in code. The backup file covers that.

## Decisions

### D1: One view owns the overlay, the card, and the accessible name

`apps/pentix-web/src/modal/Modal.tsx` renders the page layer:

```tsx
<div className="modal">
  <div className={cardClass} role="dialog" aria-modal="true" aria-labelledby={titleId}>
    {children}
  </div>
</div>
```

The caller gives `titleId`, `cardClass`, `onClose`, its children, and an optional
initial focus target. The view adds no close button, because each popup states
its own actions.

The `.modal` rule takes the overlay geometry of `.game-scores`, so the client
holds one owner of the fixed inset, the centering grid, and the dim backdrop.
`.game-scores__card` and `.dialog__card` keep their own skin.

*Alternatives considered:*

- Share only behavior and keep two overlay rules. Rejected, because two owners
  of one geometry invite a third.
- Reuse the native `<dialog>` element. Rejected, because `showModal` changes
  focus and the top layer, and the repo tests no DOM.

### D2: A store holds the open order, and every popup registers with it

`apps/pentix-web/src/modal/modalStore.ts` holds the open ids in order:

```ts
export interface ModalSnapshot {
  readonly modalCount: number
  readonly topId: number | undefined
}

export function openModal(): { readonly id: number; close(): void }
export function closeModal(id: number): void
export function modalSnapshot(): ModalSnapshot
export function hasOpenModal(): boolean
export function isTopModal(id: number): boolean
```

The store copies the shape of `loadingStore.ts`: a module value and a frozen
snapshot. It holds no listener set, because no component renders from the open
state. The two predicates keep the count and the top check inside the store.

The game listener asks `hasOpenModal()` at each keydown, because a keydown has no
render. The Escape handler asks `isTopModal(id)`. No component passes "a modal is
open" down the tree.

*Alternatives considered:*

- React context. Rejected, because `AuthDialog` mounts in `App` and the game
  dialog mounts in `Game`, so one provider would wrap both, and the `window`
  listener sits outside that subtree.
- A boolean prop through `Game`. Rejected, because the game screen knows its own
  dialog and not the auth dialog.
- `document.querySelector('.modal')`. Rejected, because it reads the DOM to
  learn state.

### D3: The key rule is a pure context field that runs first

`GameKeyContext` gains one field, `modalOpen`. `readGameKey` answers
`{ swallow: false }` for a true value before it reads `textEntry` and before it
maps the key:

```ts
if (context.modalOpen) {
  return { swallow: false }
}
```

`swallow` stays false, so the popup keeps the key. The existing `textEntry` and
`enabled` rules follow unchanged.

The listener reads the store at each keydown:

```ts
const modalOpen = modalSnapshot().modalCount > 0
```

A read per event needs no effect dependency, so the listener registers once per
phase change and never re-registers when a popup opens.

*Alternatives considered:*

- Gate the `enabled` flag of `Game` on the game dialog. Rejected, because the
  auth dialog would stay unguarded and `enabled` then means two things.
- A target climb from `event.target` to a modal node. Rejected, because focus
  returns to `body` after a click on the backdrop, so the climb finds nothing.
- A `window` listener per modal that calls `stopPropagation`. Rejected, because
  two listeners on the same target keep their order by registration, not by open
  order.

### D4: The view owns focus entry, Tab containment, and Escape

On mount the view does six things, in this order:

1. It records the focused element as the return target.
2. It calls `openModal()` and keeps the handle.
3. It focuses the initial target of the caller, the first focusable element of
   the card, or the card itself with `tabIndex` `-1`.
4. It listens on `document` for `keydown`.
5. It answers Escape through `onClose` only while `isTopModal(handle.id)` is
   true.
6. It answers Tab with the first and last focusable element of the card. It also
   pulls a Tab that starts outside the card onto the card edge.

The registration effect carries no dependency, so a render never re-runs it. A
re-run would close the handle and open a new one. That new id would then jump the
view to the top of the open order. The view reads `initialFocus`, `onClose`,
`returnFocusTo`, and `restoreFocus` through refs for the same reason.

On unmount it closes its handle and returns focus to the return target. A caller
may name an explicit return target with `returnFocusTo`, and the view then
restores that element. The game dialog names the row button, because a browser
does not always focus a button on a click.

The focusable list comes from one module-level selector in the view: `a[href]`,
`button:not([disabled])`, `input:not([disabled])`, `select:not([disabled])`,
`textarea:not([disabled])`, and `[tabindex]:not([tabindex="-1"])`.

Escape runs on `document` rather than on the card, because a key that lands
outside the card must still close the topmost popup.

*Alternatives considered:*

- Escape on the card only. Rejected, because a focus loss to `body` would leave
  the popup open with no key to close it.
- A `focusin` guard that pulls focus back. Rejected, because the Tab wrap covers
  the common path, and a guard fights the browser's own focus order.

### D5: The `Play` press states its own focus rule

The game dialog already skips focus return after a `Play` press, because the
replay overlay then covers the stage. A prop cannot carry that fact. The press
calls `onStartReplay`, and `Game` drops the dialog in the same commit. The view
then unmounts with the props it had before the press.

The view therefore takes an optional `restoreFocus` function and reads it at
unmount. `GameHighScoreDialog` passes `() => !skipFocusReturn.current`. A caller
without the prop restores focus.

*Alternatives considered:*

- A `returnFocusTo` value of `null`. Rejected, because the render sets the value
  once and the press changes no render.
- A close call from the dialog before the replay start. Rejected, because one
  press would then set two state values, and the dialog would stay open during
  the read.

### D6: The data cleanup is one transaction over three tables

The delete runs one time against `C:\db\pentix\pentix.db`:

```sql
BEGIN;
DELETE FROM high_scores;
DELETE FROM game_sessions;
DELETE FROM games;
COMMIT;
```

`games` belongs in the delete, because one game row exists for the sessions that
play it. After the session delete, no row references those games, so each one is
dead weight. No high score points at a replay target either.

The delete needs the server stopped, because the server holds the data file open
and writes a WAL. The run backs up first, then reports the count of each table
before and after.

*Alternatives considered:*

- A shipped `clear-history` command. Rejected, because the task is one data
  action, and a shipped delete invites a mistake.
- A `VACUUM`. Refused, because it rewrites the whole file, and the empty pages
  do no harm.
- A schema version bump that resets the rows. Rejected, because a version step
  stays in the code forever for one delete.

## Sequence diagrams

A keydown while a popup is open:

```text
Player        Modal view        modalStore        window listener (game)
  |               |                 |                      |
  | opens popup ->| openModal() --->| modalCount 1, topId 7|
  |               | focus card      |                      |
  | presses Enter |                 |                      |
  |               |                 |<--- modalSnapshot ---|
  |               |                 |    modalCount 1      |
  |               |                 |    readGameKey(modalOpen true)
  |               |                 |    answer: swallow false, no action
  | focused control activates       |                      |
```

One Escape with two open popups:

```text
Player        Auth dialog (top 8)   Game dialog (7)      modalStore
  |                |                     |                   |
  | Escape ------->| topId 8 == 8        |                   |
  |                | onClose ----------->|                   |
  |                | closeModal(8) ------------------------>| modalCount 1, topId 7
  |                | restore focus       |                   |
  |                |                     | stays open        |
```

## Risks / Trade-offs

- A popup that skips the view keeps the defect → the spec states the rule, and
  the code review applies it to each popup. The repo holds two popups today.
- Space on a focused button scrolls the page under the overlay → the overlay
  covers the viewport at the board height. The common screen holds no scroll. A
  scroll lock stays out of this change.
- A focus return to an element that the page dropped throws focus to `body` →
  the view reads `isConnected` before it restores focus.
- The store is module state, so a test needs a reset between cases → the test
  closes each handle it opens.
- The delete has no undo inside the data file → the backup file from
  `npm run backup:server` is the rollback, and the run stops when the backup
  fails.
- A copy of the file while the server runs loses the WAL → the run stops the
  server first.

## Migration Plan

1. Merge the client change. The view, the store, and the key rule ship together,
   because the key rule needs the store.
2. Test the earlier behavior of each popup: it opens, reads, closes on `Close`
   and Escape, and returns focus.
3. Stop `PentixServer`.
4. Run `npm run backup:server` and record the written file name.
5. Run the delete over the three tables and record the row counts before and
   after.
6. Start `PentixServer` and open the high-score panel. The table shows no row.
7. To roll back the client, revert the commit. To roll back the data, stop the
   server, copy the backup file over `C:\db\pentix\pentix.db`, and delete
   `pentix.db-wal` and `pentix.db-shm`.

## Open Questions

None. The two popup z-index values become one `.modal` value below the loading
layer, so a load still covers an open popup.
