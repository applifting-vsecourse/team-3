import { Fragment } from "react"
import { ExternalLink } from "lucide-react"

import { mapAppLinks } from "@/components/map/mapAppLinks"
import { MapView } from "@/components/map/MapView"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { toPin } from "@/features/events/components/list/EventsMap"
import { placeName } from "@/features/events/lib/formatEvent"

// a map to look around in, not a picture — the page still scrolls over it — and the way to a
// map app for directions
export function EventPlaceMap({ event }: { event: EventDetail }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="h-56 overflow-hidden rounded-lg border border-input">
        <MapView
          isScrollSafe
          label="Místo akce na mapě"
          center={{ lat: event.lat, lng: event.lng }}
          pins={[
            {
              // the pin says the state as on the list's map: lime while people are missing
              // (Figma A-05d); a cancelled event no longer misses anyone
              ...toPin(event),
              ...(event.status === "cancelled" ? { variant: "default" as const } : {}),
              label: placeName(event.address),
            },
          ]}
        />
      </div>
      <p className="hidden text-sm text-muted-foreground pointer-coarse:block">
        Mapou pohneš dvěma prsty.
      </p>
      {/* the links are 40 px high, a phone's touch target (DESIGN.md, review #416) */}
      <p className="flex flex-wrap items-center gap-x-2 text-sm">
        <span className="text-muted-foreground">Otevřít v mapách:</span>
        {mapAppLinks(event).map((app, index) => (
          <Fragment key={app.label}>
            {index > 0 ? (
              <span
                aria-hidden
                className="text-muted-foreground"
              >
                ·
              </span>
            ) : null}
            <a
              href={app.href}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-1 underline underline-offset-4"
            >
              {/* one span, so the flex link keeps the space before the hidden text */}
              <span>
                {app.label}
                <span className="sr-only"> (otevře se v novém panelu)</span>
              </span>
              <ExternalLink
                aria-hidden
                className="size-3.5"
              />
            </a>
          </Fragment>
        ))}
      </p>
    </div>
  )
}
