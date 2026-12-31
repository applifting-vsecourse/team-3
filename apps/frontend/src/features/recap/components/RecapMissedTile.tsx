import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { cn } from "@/lib/utils"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { counted, PEOPLE, tipDay, tipLine } from "@/features/recap/lib/recapCopy"

import { RecapPhoto } from "./RecapPhoto"

/** One event I missed as a photo with its caption, the whole of it the link to the detail. */
export function RecapMissedTile({
  event,
  isWide,
  hasPhoto,
}: {
  event: Recap["missed"]["events"][number]
  isWide: boolean
  /** Off where another tile has this activity's photo already: the day stands there instead. */
  hasPhoto: boolean
}) {
  return (
    <li className={cn("flex min-h-36 min-w-0", isWide && "col-span-2")}>
      <Link
        to={ROUTES.eventDetail}
        params={{ eventId: event.id }}
        className="group flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl bg-hero text-on-hero outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {hasPhoto ? (
          <span className="relative min-h-16 flex-1">
            <RecapPhoto
              activity={event.activity}
              sizes="(min-width: 48rem) 380px, 100vw"
              isOnHero
              className="absolute inset-0"
            />
          </span>
        ) : (
          <span
            aria-hidden
            className="flex min-h-16 flex-1 items-center bg-hero-pattern px-3 type-story-title"
          >
            {tipDay(event)}
          </span>
        )}
        <span className="flex flex-col gap-0.5 p-3">
          <span className="line-clamp-2 type-row-title underline-offset-4 group-hover:underline">
            {event.title}
          </span>
          <span className="text-sm">{tipLine(event)}</span>
          <span className="text-sm font-semibold">{counted(event.people, PEOPLE)}</span>
        </span>
      </Link>
    </li>
  )
}
