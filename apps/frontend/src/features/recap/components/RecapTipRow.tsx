import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

import type { RecapTip } from "@/features/recap/api/recapSchemas"
import { tipDay, tipLine } from "@/features/recap/lib/recapCopy"

import { RecapPhoto } from "./RecapPhoto"

/** Another event under the main one: one row, one link to its detail. */
export function RecapTipRow({
  tip,
  note,
  hasPhoto,
}: {
  tip: RecapTip
  note?: string | null
  /** Off where the card shows this activity's photo already: the day stands there instead. */
  hasPhoto: boolean
}) {
  return (
    <li>
      <Link
        to={ROUTES.eventDetail}
        params={{ eventId: tip.id }}
        className="group flex items-center gap-3 rounded-xl bg-hero-pattern p-2 pr-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
      >
        {hasPhoto ? (
          <RecapPhoto
            activity={tip.activity}
            sizes="56px"
            className="size-14 shrink-0 rounded-lg"
          />
        ) : (
          <span
            aria-hidden
            className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-tile-on-hero type-row-title text-hero"
          >
            {tipDay(tip)}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-1 type-row-title underline-offset-4 group-hover:underline">
            {tip.title}
          </span>
          <span className="text-sm">{[tipLine(tip), note].filter(Boolean).join(" · ")}</span>
        </span>
      </Link>
    </li>
  )
}
