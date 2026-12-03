/** The bounding box of one piece, and the cells it occupies inside that box. */
import type { Offset } from '#pentix/core'

/** The smallest box that holds every offset of one piece. */
export interface PieceBounds {
  readonly minX: number
  readonly minY: number
  readonly width: number
  readonly height: number
}

/** Returns the smallest box that holds every offset of one piece. */
export function pieceBounds(offsets: readonly Offset[]): PieceBounds {
  const xs = offsets.map((offset) => offset.x)
  const ys = offsets.map((offset) => offset.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)

  return {
    minX,
    minY,
    width: Math.max(...xs) - minX + 1,
    height: Math.max(...ys) - minY + 1,
  }
}

/**
 * Returns the `row-column` keys of the occupied cells inside a frame, shifted by
 * `shiftX` and `shiftY`, so a caller can centre the piece in a fixed frame.
 */
export function pieceCellKeys(
  offsets: readonly Offset[],
  bounds: PieceBounds,
  shiftX = 0,
  shiftY = 0,
): ReadonlySet<string> {
  return new Set(
    offsets.map(
      (offset) =>
        `${offset.y - bounds.minY + shiftY}-${offset.x - bounds.minX + shiftX}`,
    ),
  )
}
