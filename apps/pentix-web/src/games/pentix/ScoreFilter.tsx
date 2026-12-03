/** The `AI` checkbox that the panel and the game dialog share. */
interface ScoreFilterProps {
  readonly showAiScores: boolean
  readonly onChange: (next: boolean) => void
}

/**
 * The one table filter of the client. Both score surfaces keep one value, so
 * the panel and the dialog never disagree about the shown tables.
 */
export function ScoreFilter({ showAiScores, onChange }: ScoreFilterProps) {
  return (
    <label className="scores__filter">
      <input
        type="checkbox"
        checked={showAiScores}
        onChange={(event) => onChange(event.target.checked)}
      />
      AI
    </label>
  )
}
