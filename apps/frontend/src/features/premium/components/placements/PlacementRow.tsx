import { Link } from "@tanstack/react-router"
import { Sparkles, TrendingUp } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { photoOf } from "@/lib/image"
import { cn } from "@/lib/utils"

import type { Placement } from "@/features/premium/api/premiumSchemas"
import { placementStatus } from "@/features/premium/lib/placementCopy"
import { dialogSearchOnOpen } from "@/features/premium/lib/premiumSearch"

import { PlacementPeople } from "./PlacementPeople"

// the icons of the event cards' tags
const ICONS = { topping: TrendingUp, promotion: Sparkles } as const

/**
 * A topped or promoted event in the overview: its photo, its title and until when it holds, and
 * on the right one thing only — how many people joined meanwhile. The row opens the event. One
 * that is over on an event still short of people has „Zviditelnit akci“ instead, which opens
 * the detail with its dialog.
 */
export function PlacementRow({ placement, now }: { placement: Placement; now: Date }) {
  const { event, canMakeVisible } = placement
  const Icon = ICONS[placement.kind]
  const photo = photoOf(event)
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-card-border bg-card p-3">
      <Link
        to={ROUTES.eventDetail}
        params={{ eventId: event.id }}
        className="flex items-center gap-3 rounded-lg"
      >
        <span
          aria-hidden
          className="size-14 shrink-0 overflow-hidden rounded-xl bg-muted"
        >
          {photo ? (
            <img
              src={photo.src}
              srcSet={photo.srcSet}
              sizes="56px"
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-cover contrast-110 saturate-86"
            />
          ) : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="type-card-heading wrap-anywhere">{event.title}</span>
          <span
            className={cn(
              "flex items-start gap-1.5 text-sm",
              !canMakeVisible && "text-muted-foreground",
            )}
          >
            <Icon
              aria-hidden
              className="mt-0.5 size-4 shrink-0"
            />
            {placementStatus(placement, now)}
          </span>
        </span>
        {/* a handed-over event's people are its organizer's to see */}
        {canMakeVisible || placement.newPeople === null ? null : (
          <PlacementPeople
            newPeople={placement.newPeople}
            pendingCount={placement.pendingCount}
          />
        )}
      </Link>
      {canMakeVisible ? (
        <Button
          asChild
          size="lg"
          variant={placement.pendingCount >= placement.missingToMin ? "outline" : "default"}
          className="h-11 w-full"
        >
          <Link
            to={ROUTES.eventDetail}
            params={{ eventId: event.id }}
            search={dialogSearchOnOpen(placement.missingToMin)}
          >
            Zviditelnit akci
          </Link>
        </Button>
      ) : null}
    </li>
  )
}
