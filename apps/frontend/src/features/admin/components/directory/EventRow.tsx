import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { cn } from "@/lib/utils"

import type { DirectoryEvent } from "@/features/admin/api/directoryApi"
import {
  eventAttention,
  eventDateLabel,
  eventOccupancy,
  eventStatus,
  type DirectorySearch,
} from "@/features/admin/lib/directory"
import { DIRECTORY_ROW, EVENT_GRID } from "@/features/admin/lib/directoryColumns"

import { DirectoryAttention } from "./DirectoryAttention"
import { DirectoryCell } from "./DirectoryCell"
import { DirectoryRowChevron } from "./DirectoryRowChevron"

export function EventRow({ event, search }: { event: DirectoryEvent; search: DirectorySearch }) {
  const isOpen = search.id === event.id
  const status = eventStatus(event.status)
  return (
    <li>
      <Link
        to={ROUTES.adminDirectory}
        search={{ ...search, id: event.id }}
        aria-current={isOpen ? "true" : undefined}
        className={cn(DIRECTORY_ROW, EVENT_GRID, isOpen && "bg-accent")}
      >
        <DirectoryCell className="flex flex-col">
          <span className="font-semibold text-foreground">{event.title}</span>
          {/* a phone's row leaves the activity out (Figma S-02): who, when and where come next */}
          <span className="text-caption text-muted-foreground max-lg:hidden">{event.activity}</span>
        </DirectoryCell>
        <DirectoryCell>
          <span className="lg:hidden">Pořádá </span>
          {event.group ? event.group.name : event.organizer.name}
        </DirectoryCell>
        <DirectoryCell className="flex flex-wrap gap-x-1 text-muted-foreground lg:flex-col lg:text-foreground">
          <span>{eventDateLabel(event.startsAt)}</span>
          <span>
            <span
              aria-hidden
              className="lg:hidden"
            >
              ·{" "}
            </span>
            {event.locality}
            <span className="lg:hidden"> · {eventOccupancy(event)}</span>
          </span>
        </DirectoryCell>
        <DirectoryCell className="hidden lg:block">{eventOccupancy(event)}</DirectoryCell>
        <DirectoryCell className="flex flex-wrap items-center gap-2 lg:contents">
          <span className="order-2 lg:order-none">
            <DirectoryAttention
              text={eventAttention(event)}
              isReport={Boolean(event.openReports)}
            />
          </span>
          <span className="order-1 lg:order-none">
            <StatusBadge status={{ kind: "moderation", ...status }} />
          </span>
        </DirectoryCell>
        <DirectoryRowChevron />
      </Link>
    </li>
  )
}
