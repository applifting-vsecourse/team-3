import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { ChevronRight, Flag } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { cn } from "@/lib/utils"

import type {
  DirectoryEvent,
  DirectoryGroup,
  DirectoryUser,
} from "@/features/admin/api/directoryApi"
import {
  countLabel,
  dateLabel,
  eventAttention,
  eventDateLabel,
  eventOccupancy,
  eventStatus,
  groupStatus,
  reportsLabel,
  userActivity,
  userAttention,
  userStatus,
  type DirectorySearch,
} from "@/features/admin/lib/directory"

/** The desktop columns of each list (Figma S-02d, S-02ud): the heads use the same grid. */
export const EVENT_GRID =
  "lg:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,0.6fr)_minmax(0,1.5fr)_minmax(0,1fr)_1rem]"
export const EVENT_COLUMNS = ["Akce", "Pořádá", "Termín", "Lidí", "Proč pozornost", "Stav", ""]
export const USER_GRID =
  "lg:grid-cols-[minmax(0,2.2fr)_minmax(0,0.9fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_minmax(0,1fr)_1rem]"
export const USER_COLUMNS = ["Uživatel", "Od", "Aktivita", "Proč pozornost", "Stav", ""]
export const GROUP_GRID =
  "lg:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,0.6fr)_minmax(0,1.5fr)_minmax(0,1fr)_1rem]"
export const GROUP_COLUMNS = [
  "Skupina",
  "Spravuje",
  "Lokalita",
  "Členů",
  "Proč pozornost",
  "Stav",
  "",
]

const MEMBERS = ["člen", "členové", "členů"] as const

const ROW =
  "grid grid-cols-[minmax(0,1fr)_1rem] items-center gap-x-3 gap-y-1 py-3 text-sm transition-colors hover:bg-accent lg:gap-y-0"

/** „Proč pozornost“: with the flag when people reported it. */
function Attention({ text, isReport }: { text: string | null; isReport: boolean }) {
  if (!text) return <span className="hidden text-muted-foreground lg:inline">–</span>
  return (
    <span className="flex min-w-0 items-center gap-1 text-foreground">
      {isReport ? (
        <Flag
          aria-hidden
          className="size-4 shrink-0"
        />
      ) : null}
      <span className="min-w-0">{text}</span>
    </span>
  )
}

/** A cell that on a phone joins the lines under the title, and on desktop is its own column. */
function Cell({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("col-start-1 min-w-0 lg:col-start-auto", className)}>{children}</span>
}

function RowChevron() {
  return (
    <ChevronRight
      aria-hidden
      className="col-start-2 row-span-6 row-start-1 size-4 text-muted-foreground lg:col-start-auto lg:row-span-1 lg:row-start-auto"
    />
  )
}

export function EventRow({ event, search }: { event: DirectoryEvent; search: DirectorySearch }) {
  const isOpen = search.id === event.id
  const status = eventStatus(event.status)
  return (
    <li>
      <Link
        to={ROUTES.adminDirectory}
        search={{ ...search, id: event.id }}
        aria-current={isOpen ? "true" : undefined}
        className={cn(ROW, EVENT_GRID, isOpen && "bg-accent")}
      >
        <Cell className="flex flex-col">
          <span className="font-semibold text-foreground">{event.title}</span>
          {/* a phone's row leaves the activity out (Figma S-02): who, when and where come next */}
          <span className="text-caption text-muted-foreground max-lg:hidden">{event.activity}</span>
        </Cell>
        <Cell>
          <span className="lg:hidden">Pořádá </span>
          {event.group ? event.group.name : event.organizer.name}
        </Cell>
        <Cell className="flex flex-wrap gap-x-1 text-muted-foreground lg:flex-col lg:text-foreground">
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
        </Cell>
        <Cell className="hidden lg:block">{eventOccupancy(event)}</Cell>
        <Cell className="flex flex-wrap items-center gap-2 lg:contents">
          <span className="order-2 lg:order-none">
            <Attention
              text={eventAttention(event)}
              isReport={Boolean(event.openReports)}
            />
          </span>
          <span className="order-1 lg:order-none">
            <StatusBadge status={{ kind: "moderation", ...status }} />
          </span>
        </Cell>
        <RowChevron />
      </Link>
    </li>
  )
}

export function UserRow({ user, search }: { user: DirectoryUser; search: DirectorySearch }) {
  const isOpen = search.id === user.id
  return (
    <li>
      <Link
        to={ROUTES.adminDirectory}
        search={{ ...search, id: user.id }}
        aria-current={isOpen ? "true" : undefined}
        className={cn(ROW, USER_GRID, isOpen && "bg-accent")}
      >
        <Cell className="flex items-center gap-3">
          <PersonAvatar
            name={user.name}
            className="size-9"
          />
          <span className="flex min-w-0 flex-col">
            <span className="font-semibold text-foreground">{user.name}</span>
            <span className="truncate text-caption text-muted-foreground">{user.email}</span>
          </span>
        </Cell>
        <Cell className="text-muted-foreground lg:text-foreground">
          <span className="lg:hidden">Účet od </span>
          {dateLabel(user.createdAt)}
        </Cell>
        <Cell>{userActivity(user)}</Cell>
        <Cell className="flex flex-wrap items-center gap-2 lg:contents">
          <span className="order-2 lg:order-none">
            <Attention
              text={userAttention(user)}
              isReport={Boolean(user.attention)}
            />
          </span>
          <span className="order-1 lg:order-none">
            <StatusBadge status={{ kind: "moderation", ...userStatus(user) }} />
          </span>
        </Cell>
        <RowChevron />
      </Link>
    </li>
  )
}

/** A group opens its own page: there is no group panel in Správa (yet). */
export function GroupRow({ group }: { group: DirectoryGroup }) {
  const reports = group.openReports
  return (
    <li>
      <Link
        to={ROUTES.groupDetail}
        params={{ groupId: group.id }}
        className={cn(ROW, GROUP_GRID)}
      >
        <Cell className="flex flex-col">
          <span className="font-semibold text-foreground">{group.name}</span>
          <span className="text-caption text-muted-foreground">
            {group.activity} · {group.type === "public" ? "veřejná" : "neveřejná"}
          </span>
        </Cell>
        <Cell>
          <span className="lg:hidden">Spravuje </span>
          {group.admins.map((admin) => admin.name).join(", ") || "–"}
        </Cell>
        <Cell className="text-muted-foreground lg:text-foreground">
          {group.locality}
          <span className="lg:hidden"> · {countLabel(group.members, MEMBERS)}</span>
        </Cell>
        <Cell className="hidden lg:block">{group.members}</Cell>
        <Cell className="flex flex-wrap items-center gap-2 lg:contents">
          <span className="order-2 lg:order-none">
            <Attention
              text={
                reports
                  ? reportsLabel(reports)
                  : group.deactivatedAt
                    ? `Neaktivní od ${dateLabel(group.deactivatedAt)}`
                    : null
              }
              isReport={Boolean(reports)}
            />
          </span>
          <span className="order-1 lg:order-none">
            <StatusBadge status={{ kind: "moderation", ...groupStatus(group.status) }} />
          </span>
        </Cell>
        <RowChevron />
      </Link>
    </li>
  )
}
