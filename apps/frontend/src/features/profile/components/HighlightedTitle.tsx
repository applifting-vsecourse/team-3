/** A section heading with its one keyword highlighted: „Moje **hodnocení**“ (DESIGN.md › Type). */
export function HighlightedTitle({
  before,
  keyword,
  after,
}: {
  before?: string
  keyword: string
  after?: string
}) {
  return (
    <>
      {before ? `${before} ` : null}
      <span className="highlight-keyword">{keyword}</span>
      {after ? ` ${after}` : null}
    </>
  )
}
