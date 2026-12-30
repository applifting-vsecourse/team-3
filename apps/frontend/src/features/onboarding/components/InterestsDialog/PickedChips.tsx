import { useRef, useState } from "react"
import { X } from "lucide-react"

import { Button } from "@/components/ui/button"

/** Up to this many are all shown; a longer list is cut, so the cards aren't pushed off screen. */
const SHOWN_WHOLE = 8
const SHOWN_WHEN_CUT = 4
/** Small to the eye, 42 px to the finger: `after` reaches into the gap between the rows. */
const CHIP =
  "relative h-auto min-h-7.5 gap-1 rounded-full border-tile-border py-1.5 text-caption leading-4 after:absolute after:inset-x-0 after:-inset-y-1.5"

/** What is picked: how many, why no more at the limit, and each with a cross to take it back. */
export function PickedChips({
  picked,
  limit,
  isDisabled,
  onRemove,
}: {
  picked: { id: string; name: string }[]
  limit: number
  isDisabled: boolean
  onRemove: (id: string) => void
}) {
  const [isWhole, setIsWhole] = useState(false)
  const countRef = useRef<HTMLDivElement>(null)
  const isCut = !isWhole && picked.length > SHOWN_WHOLE
  const shown = isCut ? picked.slice(0, SHOWN_WHEN_CUT) : picked
  const isFull = picked.length >= limit
  // the chip pressed goes away: the focus stays here, not at the page's start
  const keepFocus = () => countRef.current?.focus({ preventScroll: true })
  return (
    <div className="flex flex-col gap-2">
      <div
        ref={countRef}
        role="status"
        tabIndex={-1}
        className="flex flex-col gap-2 text-sm outline-none"
      >
        <p className="font-semibold">
          {isFull ? `Vybráno ${picked.length} z ${limit}` : `Vybráno ${picked.length}`}
        </p>
        {isFull ? (
          <p>Víc než {limit} zájmů vybrat nejde. Některý odeber a pak přidej jiný.</p>
        ) : null}
      </div>
      {picked.length > 0 ? (
        <ul
          aria-label="Vybrané zájmy"
          className="flex flex-wrap gap-x-2 gap-y-3"
        >
          {shown.map(({ id, name }) => (
            <li key={id}>
              <Button
                type="button"
                variant="outline"
                aria-label={`Odebrat zájem ${name}`}
                disabled={isDisabled}
                className={`${CHIP} bg-secondary pr-2 pl-3`}
                onClick={() => {
                  onRemove(id)
                  keepFocus()
                }}
              >
                {name}
                <X
                  aria-hidden
                  className="size-3.5"
                />
              </Button>
            </li>
          ))}
          {isCut ? (
            <li>
              <Button
                type="button"
                variant="outline"
                className={`${CHIP} px-3`}
                onClick={() => {
                  setIsWhole(true)
                  keepFocus()
                }}
              >
                Zobrazit všech {picked.length}
              </Button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  )
}
