/** The two labels of the game-over restart action. */
export const PLAY_AGAIN_LABEL = 'Play again'
export const NEW_GAME_LABEL = 'New game'

/**
 * Returns the restart label of a finished game. A replay starts a fresh game
 * from `New game`, so the player does not read it as a replay of the same game.
 */
export function restartActionLabel(isReplay: boolean): string {
  return isReplay ? NEW_GAME_LABEL : PLAY_AGAIN_LABEL
}

/** The hover tooltip of the restart action, with its `Enter` hotkey. */
export function restartActionTitle(isReplay: boolean): string {
  return `${restartActionLabel(isReplay)} (Enter)`
}
