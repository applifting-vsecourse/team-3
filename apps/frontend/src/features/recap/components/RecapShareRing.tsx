import { ofEvents } from "@/features/recap/lib/recapCopy"

/** Over this many the pieces would be hairs: the ring is then two plain arcs. */
const MAX_PIECES = 12
const RADIUS = 42

/** A ring of all my events, the ones in this place filled in, the count in the middle. */
export function RecapShareRing({ count, total }: { count: number; total: number }) {
  const isWhole = count === total
  const isPieces = !isWhole && total <= MAX_PIECES
  const arcs = isPieces
    ? Array.from({ length: total }, (_, index) => ({
        from: index,
        length: 0.9,
        isMine: index < count,
      }))
    : [
        { from: 0, length: total, isMine: false },
        { from: 0, length: count, isMine: true },
      ]
  return (
    <div className="relative aspect-square w-full max-w-[min(21rem,42dvh)] low-wide:max-w-[60dvh]">
      <svg
        viewBox="0 0 100 100"
        aria-hidden
        className="size-full -rotate-90"
      >
        {arcs.map(({ from, length, isMine }, index) => (
          <circle
            key={index}
            cx="50"
            cy="50"
            r={RADIUS}
            pathLength={total}
            strokeDasharray={length >= total ? undefined : `${length} ${total}`}
            strokeDashoffset={-from}
            strokeWidth="13"
            className={isMine ? "fill-none stroke-hero" : "fill-none stroke-muted"}
          />
        ))}
      </svg>
      <p className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="type-story-number text-[clamp(4rem,min(14dvh,28vw),7rem)]">{count}</span>
        <span className="mt-2 type-card-heading">{ofEvents(total)}</span>
      </p>
    </div>
  )
}
