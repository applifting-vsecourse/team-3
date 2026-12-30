import { Link } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"

import { ROUTES } from "@/app/routes"

import { periodLabel } from "@/features/recap/lib/recapCopy"

/** The recaps one can open, the latest first; the years belong to Plus and say so. */
export function RecapPeriodList({
  periods,
  note,
}: {
  periods: readonly string[]
  /** „V tarifu Plus“ after a year. */
  note?: string
}) {
  return (
    <ul className="flex max-w-2xl flex-col divide-y divide-border">
      {periods.map((period) => (
        <li key={period}>
          <Link
            to={ROUTES.recap}
            params={{ period }}
            className="flex min-h-14 items-center gap-3 rounded-lg py-2 underline-offset-4 hover:underline"
          >
            <span className="type-row-title">{periodLabel(period)}</span>
            {note ? <span className="text-sm text-muted-foreground">{note}</span> : null}
            <ChevronRight
              aria-hidden
              className="ml-auto size-5 shrink-0"
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}
