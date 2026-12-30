import { MotifCircles } from "./MotifCircles"

/**
 * A section band's logo motif on desktop (N41, Figma C-01d › Motiv loga (vychází zespodu)):
 * 235 px circles rising from the band's bottom edge, 67 px of the lower row showing, the ring
 * 20 px left of the band's action — wherever its width puts it — or at the content's right edge.
 * The faint dots may lie behind the line, the lime ring never under text. Only from xl, where
 * the title and its line stay clear of the ring. Decoration — hidden from assistive tech.
 */
export function SectionMotif({ actionWidth }: { actionWidth: number }) {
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
