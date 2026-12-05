/**
 * The one open order of the modal views. A view registers on mount and receives
 * the function that ends its own registration. The newest id is the top, so one
 * Escape closes one view.
 */
export interface ModalSnapshot {
  readonly modalCount: number
  readonly topId: number | undefined
}

/** One open modal view: its id and the function that closes it. */
export interface ModalHandle {
  readonly id: number
  close(): void
}

/** The open ids in open order, oldest first. */
let openIds: readonly number[] = []
let nextId = 0
let snapshot: ModalSnapshot = Object.freeze({
  modalCount: 0,
  topId: undefined,
})

function publish(): void {
  snapshot = Object.freeze({
    modalCount: openIds.length,
    topId: openIds[openIds.length - 1],
  })
}

/** Opens one modal view and answers its handle. */
export function openModal(): ModalHandle {
  nextId += 1
  const id = nextId
  openIds = [...openIds, id]
  publish()

  return Object.freeze({ id, close: () => closeModal(id) })
}

/** Closes one open modal view. An id that is not open changes nothing. */
export function closeModal(id: number): void {
  if (!openIds.includes(id)) {
    return
  }

  openIds = openIds.filter((openId) => openId !== id)
  publish()
}

/** Returns the current open count and the id of the newest open view. */
export function modalSnapshot(): ModalSnapshot {
  return snapshot
}

/** True while at least one modal view is open. */
export function hasOpenModal(): boolean {
  return snapshot.modalCount > 0
}

/** True when the named view is the newest open one, so it owns the keyboard. */
export function isTopModal(id: number): boolean {
  return snapshot.topId === id
}
