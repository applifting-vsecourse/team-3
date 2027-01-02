import { MotifCircles } from "./MotifCircles"

/**
 * The logo rising from the band's bottom edge on desktop, the same on every page (Figma: Motiv
 * loga / Stránka): the ring ends 20 px left of the band's action, wherever its width puts it, or
 * at the content's right edge. The faint dots may lie behind the text, the lime ring never does:
 * only from xl, where the title and its line stay clear of it. Decoration.
 */
export function BandMotif({ actionWidth }: { actionWidth: number }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 hidden overflow-hidden xl:block"
    >
      <div className="relative mx-auto h-full max-w-7xl px-10">
        <svg
          viewBox="0 0 484 484"
          width={484}
          height={484}
          className="absolute -bottom-42"
          style={{ right: 40 + (actionWidth > 0 ? actionWidth + 20 : 0) }}
        >
          <MotifCircles
            size={235}
            gap={14}
            stroke={5}
          />
        </svg>
      </div>
    </div>
  )
}
