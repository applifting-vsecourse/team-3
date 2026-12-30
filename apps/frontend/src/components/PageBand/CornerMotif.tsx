import { cn } from "@/lib/utils"

/**
 * On a phone the detail's band has the logo's faint dots in its top-right corner, the ring
 * past the edge (Figma A-05 › Motiv loga (návrh 16)); from `md` the big motif takes over (xl).
 * Decoration — hidden from assistive tech.
 */
export function CornerMotif({ isUntilLg = false }: { isUntilLg?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        isUntilLg ? "lg:hidden" : "md:hidden",
      )}
    >
      <svg
        viewBox="0 0 194 194"
        width={194}
        height={194}
        className="absolute -top-4 -right-22"
      >
        <circle
          cx="45"
          cy="45"
          r="45"
          className="fill-on-hero opacity-12"
        />
        <circle
          cx="149"
          cy="45"
          r="45"
          className="fill-on-hero opacity-12"
        />
        <circle
          cx="45"
          cy="149"
          r="45"
          className="fill-on-hero opacity-12"
        />
        <circle
          cx="149"
          cy="149"
          r="43.5"
          strokeWidth="3"
          className="fill-none stroke-primary"
        />
      </svg>
    </div>
  )
}
