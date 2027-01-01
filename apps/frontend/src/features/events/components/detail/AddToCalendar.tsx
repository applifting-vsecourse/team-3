import { CalendarPlus, ChevronDown, Download, ExternalLink } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import {
  downloadIcs,
  googleCalendarUrl,
  type CalendarEvent,
} from "@/features/events/lib/calendarExport"

import { eventDetailPath } from "./ShareEventButton"

type AddToCalendarProps = {
  event: Pick<
    EventDetail,
    "id" | "title" | "startsAt" | "endsAt" | "address" | "lat" | "lng" | "activity"
  >
  /** The viewer goes: the primary button of the panel; anyone else gets an outline one. */
  isProminent?: boolean
  className?: string
}

/** What both ways carry: the time, the place and the way back — no description, nobody's name. */
export function calendarEventOf(event: AddToCalendarProps["event"], origin: string): CalendarEvent {
  return {
    id: event.id,
    title: event.title,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    address: event.address,
    lat: event.lat,
    lng: event.lng,
    url: new URL(eventDetailPath(event.id), origin).toString(),
    summary: `${event.activity.name} · HobbyHub`,
  }
}

/**
 * „Přidat do kalendáře“ (PO-05): an .ics file for Apple, Outlook and the rest, or Google
 * Calendar's form filled in. The file is a copy: what the organizer changes later doesn't reach
 * it, and the menu says so. DESIGN.md › Menus.
 */
export function AddToCalendar({ event, isProminent = false, className }: AddToCalendarProps) {
  const calendarEvent = calendarEventOf(event, window.location.origin)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={isProminent ? "default" : "outline"}
          // DESIGN › Accessibility: a 40 px target on a phone; the same height as its neighbours
          className={cn("h-10 w-full", className)}
        >
          <CalendarPlus aria-hidden />
          Přidat do kalendáře
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-(--radix-dropdown-menu-trigger-width) min-w-64 rounded-2xl border-card-border p-1.5"
      >
        <DropdownMenuItem
          className="min-h-10"
          onSelect={() => downloadIcs(calendarEvent)}
        >
          <Download aria-hidden />
          Apple, Outlook a další (.ics)
        </DropdownMenuItem>
        <DropdownMenuItem
          asChild
          className="min-h-10"
        >
          <a
            href={googleCalendarUrl(calendarEvent)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink aria-hidden />
            Google Kalendář <span className="sr-only">(otevře se v novém panelu)</span>
          </a>
        </DropdownMenuItem>
        <DropdownMenuLabel className="text-caption font-normal text-muted-foreground">
          Pozdější změny akce se do kalendáře samy nepromítnou.
        </DropdownMenuLabel>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
