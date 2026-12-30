import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { activityPhoto } from "@/assets/activity-photos"
import { ActivityTile } from "@/components/ActivityTile/ActivityTile"

import type { RecapTip } from "@/features/recap/api/recapSchemas"
import { tipLine } from "@/features/recap/lib/recapCopy"

/** An event on a card: its photo, the title leading to the detail, when and how far. */
export function RecapTipRow({
  tip,
  note,
  action,
}: {
  tip: RecapTip
  /** „Petr jde“, „12 lidí“ */
  note?: string | null
  action?: ReactNode
}) {
  const photo = activityPhoto(tip.activity.slug)
  return (
    <li className="pointer-events-auto flex items-center gap-3 rounded-xl bg-hero-pattern p-3">
      {photo ? (
        <img
          src={photo.src}
          alt=""
          className="size-14 shrink-0 rounded-lg object-cover contrast-110 saturate-86"
        />
      ) : (
        <ActivityTile
          activity={tip.activity}
          className="size-14"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link
          to={ROUTES.eventDetail}
          params={{ eventId: tip.id }}
          className="line-clamp-2 type-row-title underline-offset-4 hover:underline"
        >
          {tip.title}
        </Link>
        <p className="text-sm text-on-hero-muted">{tipLine(tip)}</p>
        {note ? <p className="text-sm font-semibold">{note}</p> : null}
      </div>
      {action}
    </li>
  )
}
