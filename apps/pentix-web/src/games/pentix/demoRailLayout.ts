/**
 * Returns the rail column count for one board count. One or two boards use one
 * or two columns, three to four use two, five to nine use three, and the rest
 * keep four.
 */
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

/**
 * Returns the rail row count for one board count. One or two boards use one
 * row, three to six use two, and the rest use three.
 */
export function demoRailRowCount(boardCount: number): 1 | 2 | 3 {
  if (boardCount === 0) {
    return 1
  }
  const rowCount = Math.ceil(boardCount / demoRailColumnCount(boardCount))
  if (rowCount >= 3) {
    return 3
  }
  return rowCount === 2 ? 2 : 1
}
