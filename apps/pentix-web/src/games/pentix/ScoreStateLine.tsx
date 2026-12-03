/** The one state line of a score surface. */
export function ScoreStateLine({ text }: { readonly text?: string }) {
  if (text === undefined) {
    return null
  }

  return (
    <p className="scores__state" aria-live="polite">
      {text}
    </p>
  )
}