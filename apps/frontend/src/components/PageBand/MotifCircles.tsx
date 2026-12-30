/** The four circles of the logo in a box of `size`: three faint dots and the lime ring. */
export function MotifCircles({ size, gap, stroke }: { size: number; gap: number; stroke: number }) {
  const r = size / 2
  const far = size + gap + r
  return (
    <>
      <circle
        cx={r}
        cy={r}
        r={r}
        className="fill-hero-pattern"
      />
      <circle
        cx={far}
        cy={r}
        r={r}
        className="fill-hero-pattern"
      />
      <circle
        cx={r}
        cy={far}
        r={r}
        className="fill-hero-pattern"
      />
      <circle
        cx={far}
        cy={far}
        r={r - stroke / 2}
        strokeWidth={stroke}
        className="fill-none stroke-primary"
      />
    </>
  )
}
