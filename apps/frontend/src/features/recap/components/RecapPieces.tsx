import { Check, X } from "lucide-react"

import { cn } from "@/lib/utils"

import { counted, HELD, UNFILLED } from "@/features/recap/lib/recapCopy"

/** More circles than this say nothing the words beside them don't. */
const MAX_PIECES = 12

/**
 * My events one by one, the logo's dots: what took place is full with a tick, what didn't fill is
 * a ring with a cross, each group with its count in words.
 */
export function RecapPieces({ held, unfilled }: { held: number; unfilled: number }) {
  const isDrawn = held + unfilled <= MAX_PIECES
  const groups = [
    {
      count: held,
      label: counted(held, HELD),
      Icon: Check,
      look: "bg-primary text-primary-foreground",
    },
    {
      count: unfilled,
      label: counted(unfilled, UNFILLED),
      Icon: X,
      look: "border-2 border-on-hero",
    },
  ].filter(({ count }) => count > 0)
  return (
    <ul className="flex flex-wrap gap-x-8 gap-y-4">
      {groups.map(({ count, label, Icon, look }) => (
        <li
          key={label}
          className="flex flex-col gap-2"
        >
          <span
            aria-hidden
            className="flex flex-wrap gap-2"
          >
            {Array.from({ length: isDrawn ? count : 1 }, (_, index) => (
              <span
                key={index}
                className={cn("flex size-12 items-center justify-center rounded-full", look)}
              >
                <Icon className="size-6" />
              </span>
            ))}
          </span>
          <span className="font-semibold">{label}</span>
        </li>
      ))}
    </ul>
  )
}
