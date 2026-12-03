/** A tiny (5px-per-mino) drawing of a catalog piece, used in the piece counters. */
import { getPieceDefinition, type PieceKey } from '#pentix/core'

import { getPieceColor } from '../../engine/colors.ts'
import { pieceBounds, pieceCellKeys } from '../../engine/pieceGeometry.ts'

export function PieceMini({ pieceKey }: { pieceKey: PieceKey }) {
  const definition = getPieceDefinition(pieceKey)
  const bounds = pieceBounds(definition.offsets)
  const occupied = pieceCellKeys(definition.offsets, bounds)
  const color = getPieceColor(pieceKey)

  const cells = []
  for (let row = 0; row < bounds.height; row += 1) {
    for (let column = 0; column < bounds.width; column += 1) {
      const filled = occupied.has(`${row}-${column}`)
      cells.push(
        <div
          key={`${row}-${column}`}
          className={
            filled
              ? 'piece-mini__cell piece-mini__cell--filled'
              : 'piece-mini__cell'
          }
          style={filled ? { backgroundColor: color } : undefined}
        />,
      )
    }
  }

  return (
    <div
      className="piece-mini"
      aria-hidden="true"
      style={{
        gridTemplateColumns: `repeat(${bounds.width}, var(--piece-mini-cell))`,
        gridTemplateRows: `repeat(${bounds.height}, var(--piece-mini-cell))`,
      }}
    >
      {cells}
    </div>
  )
}