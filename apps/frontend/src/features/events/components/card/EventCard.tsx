import { Fragment } from "react"
import { Link } from "@tanstack/react-router"
import { Lock, Sparkles, TrendingUp, Users, type LucideIcon } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ActivityLine } from "@/components/ActivityLine/ActivityLine"
import { CapacityBar } from "@/components/CapacityBar/CapacityBar"
import { CardTag } from "@/components/CardTag/CardTag"
import { StatusBadge, type BadgeStatus } from "@/components/StatusBadge/StatusBadge"
import { occupancyBesideBadge, occupancyCount } from "@/lib/occupancy"
import { cn } from "@/lib/utils"

import type { PublicEvent } from "@/features/events/api/eventSchemas"
import {
  capacityStatus,
  eventDateParts,
  formatEventStart,
  isEventInProgress,
  organizerRatingLabel,
  placeName,
} from "@/features/events/lib/formatEvent"

import { EventPhoto } from "./EventPhoto"
import { PlacementTags } from "./PlacementTags"
import { SaveEventToggle, type SaveEventToggleProps } from "./SaveEventToggle"

/**
 * `row` – Karta akce/Foto řádek: the /akce list, a column of events. `grid` – Karta akce/Foto:
 * a grid of cards. `responsive` – a grid on a phone is one column, so row there and grid
 * from `md` (Figma A-01 / A-01d, C-01 / C-01d).
 */
export type EventCardVariant = "row" | "grid" | "responsive"

type CardEvent = PublicEvent & {
  status?: "published" | "cancelled" | "hidden"
  /** A group's page and the detail carry it instead of `membersOnly`. */
  visibility?: "public" | "private" | "members"
  /** Pořádám: until when my event is topped and promoted; only its organizer gets it. */
  promotedUntil?: Date | null
  recommendedUntil?: Date | null
}

type EventCardProps = {
  event: CardEvent
  variant?: EventCardVariant
  /** Selected: its pin is highlighted on the map — a 2 px ring that doesn't change its size. */
  isHighlighted?: boolean
  onMouseEnter?: () => void
  onMouseLeave?: () => void
  /** Instead of the occupancy, e.g. the user's place in „Moje akce“. */
  status?: BadgeStatus
  /**
   * The grid card's numbers beside the badge; „5 z 12 · min. 6“ by default (#189). Where the
   * badge isn't the occupancy, say how many are missing here — `attendingNumbers`.
   */
  numbers?: string
  /** The row card's line starts with it, e.g. „chybí 1“ where the badge says „Jdu“ (C-01). */
  rowLead?: string
  /** The row card's line ends with it instead of the place, e.g. „2 žádosti čekají“ (C-02). */
  rowTail?: string
  /** h3 under a section heading. */
  titleAs?: "h2" | "h3"
  /** The management's card leaves the occupancy to the big bar under it (Figma D-03). */
  hasBar?: boolean
  /**
   * The start of the description, in the map preview (#56): the grid card shows it under the
   * title instead of the place (Figma A-03ad); the row card in two lines under its line, so
   * the time and the place stay (a phone's preview).
   */
  summary?: string | null
  /** With okolí: km from the chosen locality's centre at the end of the row line (#57, Figma A-02gd). */
  distanceKm?: number | null
  /**
   * A group's event names its group under the title (Figma Karta akce › Skupina, #304), so
   * it is clear at a glance where it happens. In Moje only (C-01, C-02); elsewhere (/akce,
   * the landing page, the group's own page) it would be a new story for the PO.
   */
  isGroupShown?: boolean
  /** The bookmark, from `CardSave` (#80): only where Figma has it, for a signed-in viewer. */
  save?: SaveEventToggleProps | null
  className?: string
}

/**
 * An event in a list or a grid (Figma: Karta akce/Foto, Karta akce/Foto řádek; DESIGN.md ›
 * Event card): the activity photo with the date tile, the activity, the title, where, and the
 * occupancy.
 * The title links to the detail; its ::after stretches over the card, so the whole card is
 * clickable while the link is still named by the title. The focus ring moves to the card.
 */
export function EventCard({
  event,
  variant = "row",
  isHighlighted,
  onMouseEnter,
  onMouseLeave,
  status,
  numbers,
  rowLead,
  rowTail,
  titleAs: Title = "h2",
  hasBar = true,
  summary,
  distanceKm,
  isGroupShown = false,
  save,
  className,
}: EventCardProps) {
  const isCancelled = event.status === "cancelled"
  // without a status of its own (a friend's „Kam jde“), a running event still says „Probíhá“,
  // not an occupancy to sign up for (QA-A297, #272)
  const shownStatus: BadgeStatus =
    status ??
    (isEventInProgress(event, new Date()) ? { kind: "in-progress" } : capacityStatus(event))
  const { time } = eventDateParts(event.startsAt)
  const place = placeName(event.address)
  const organizerRating = organizerRatingLabel(event)
  const cardNumbers = numbers ?? (isCancelled ? occupancyCount(event) : occupancyBesideBadge(event))
  const distance =
    distanceKm === null || distanceKm === undefined
      ? undefined
      : `${distanceKm.toLocaleString("cs", { maximumFractionDigits: 1 })} km`
  const role = viewerRoleShown(event, status)
  const properties = eventProperties(event)
  // going or waiting, the free spots aren't news; only people missing still are (Verča 5. 12.)
  // (a badge of its own, like „Probíhá“, stays). A full event is news to who waits for approval:
  // „Plno“ stays for them (review #599)
  const isOccupancyHidden =
    !status &&
    (role === "approved" || (role === "pending" && !event.isFull)) &&
    event.missingToMin === 0
  // the time is in the <time> above for a screen reader: here only for the eye (QA-16)
  const rowLine = [
    { text: rowLead },
    { text: time, isVisualOnly: true },
    ...(rowTail ? [{ text: rowTail }] : [{ text: place }, { text: event.locality.name }]),
  ]
    .filter((part) => Boolean(part.text))
    .map((part, index) => (
      <Fragment key={index}>
        {index > 0 ? " · " : null}
        {part.isVisualOnly ? <span aria-hidden>{part.text}</span> : part.text}
      </Fragment>
    ))

  return (
    <article
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={cn(
        // isolate: the bookmark's z-1 (SaveEventToggle) stays inside the card, over its stretched
        // link, never over a sticky bar of the page (review #730: GroupProfile's „Přidat se“)
        "relative isolate rounded-2xl border border-card-border bg-card text-card-foreground transition-colors hover:border-foreground",
        "has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring",
        isHighlighted && "ring-2 ring-foreground",
        {
          row: "flex items-center gap-3 p-3",
          grid: "flex h-full flex-col overflow-hidden",
          responsive:
            "flex items-center gap-3 p-3 md:h-full md:flex-col md:items-stretch md:gap-0 md:overflow-hidden md:p-0",
        }[variant],
        className,
      )}
    >
      <EventPhoto
        event={event}
        variant={variant}
        isGoing={role === "approved"}
      />
      <div
        className={
          {
            row: "flex min-w-0 flex-1 flex-col gap-1",
            grid: "flex flex-1 flex-col gap-2 px-5 pt-4 pb-5",
            responsive: "flex min-w-0 flex-1 flex-col gap-1 md:gap-2 md:px-5 md:pt-4 md:pb-5",
          }[variant]
        }
      >
        <Title
          className={cn(
            "line-clamp-2 wrap-anywhere",
            save && "pr-9",
            {
              row: "type-row-title",
              grid: "type-card-title",
              responsive: "type-row-title md:type-card-title",
            }[variant],
          )}
        >
          <Link
            to={ROUTES.eventDetail}
            params={{ eventId: event.id }}
            className="outline-none after:absolute after:inset-0 after:rounded-2xl"
          >
            {event.title}
          </Link>
        </Title>
        {/* the sticker on the photo is hidden with it: here it is said */}
        {role === "approved" ? <span className="sr-only">Jdu</span> : null}
        {/* the bookmark (#80, Figma Karta akce/Záložka): top right in the content, never on the
            photo; after the title in the DOM, beside the link and not in it. Its negative margins
            let the lines below start beside it, which leave it room on the right */}
        {save ? (
          <SaveEventToggle
            {...save}
            placement="card"
            label={`Uložit akci ${event.title}`}
            className={cn(
              "order-first -mt-2 -mr-2 self-end",
              { row: "-mb-9", grid: "-mb-10", responsive: "-mb-9 md:-mb-10" }[variant],
            )}
          />
        ) : null}
        {/* above the title on screen, as the detail's band has it (#348); right after it in the
            DOM, so a screen reader hears the title first and the activity next (review #397) */}
        <ActivityLine
          activity={event.activity}
          className={cn("order-first", save && "pr-9")}
        />
        {event.group && isGroupShown ? (
          <p className="flex min-w-0 items-center gap-1 text-caption font-semibold text-secondary-foreground md:text-sm">
            <Users
              aria-hidden
              className="size-3.5 shrink-0"
            />
            <span className="sr-only">Skupina: </span>
            <span className="truncate">{event.group.name}</span>
          </p>
        ) : null}
        {/* the date tile is a picture of it */}
        <time
          dateTime={event.startsAt.toISOString()}
          className="sr-only"
        >
          {formatEventStart(event.startsAt)}
        </time>
        {variant === "grid" ? null : (
          <p
            className={cn(
              "flex min-w-0 text-caption text-muted-foreground",
              variant === "responsive" && "md:hidden",
            )}
          >
            {/* Keep distance visible. Without it, give the place a second line. */}
            <span className={distance ? "truncate" : "line-clamp-2 min-w-0 wrap-anywhere"}>
              {rowLine}
            </span>
            {distance ? <Distance km={distance} /> : null}
          </p>
        )}
        {variant === "row" && summary ? (
          <p className="line-clamp-2 text-caption text-muted-foreground">{summary}</p>
        ) : null}
        {variant === "row" ? null : summary ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">{summary}</p>
        ) : (
          <p
            className={cn(
              "flex min-w-0 text-sm text-muted-foreground",
              variant === "responsive" && "hidden md:flex",
            )}
          >
            <span className="truncate">
              {place} · {event.locality.name}
            </span>
            {distance ? <Distance km={distance} /> : null}
          </p>
        )}
        {properties.length > 0 ? <EventProperties properties={properties} /> : null}
        {hasPlacementEnd(event) ? (
          <PlacementTags
            promotedUntil={event.promotedUntil}
            recommendedUntil={event.recommendedUntil}
          />
        ) : null}
        {role === "pending" || role === "organizer" ? (
          // the viewer's own place has a line of its own (N43): never squeezed beside the activity
          <p className="flex">
            {role === "pending" ? (
              <StatusBadge status={{ kind: "pending" }} />
            ) : (
              <CardTag kind="organizer" />
            )}
          </p>
        ) : null}
        <div
          className={
            {
              row: "flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-1",
              grid: "mt-auto flex flex-wrap items-center gap-2 pt-2",
              responsive: "flex flex-wrap items-center gap-2 pt-1 md:mt-auto md:pt-2",
            }[variant]
          }
        >
          {/* only in „Od dobře hodnocených“, why the event is there (PO-04, #532): under the properties,
              over the occupancy, so a grid's cards keep their footers aligned */}
          {organizerRating ? (
            <p
              className={cn(
                "basis-full text-caption font-medium text-muted-foreground",
                variant !== "row" && "md:text-sm",
              )}
            >
              {organizerRating}
            </p>
          ) : null}
          {isOccupancyHidden ? null : (
            <StatusBadge
              status={shownStatus}
              className="h-auto min-h-6 max-w-full py-0.5 leading-tight wrap-anywhere whitespace-normal"
            />
          )}
          {/* the row card draws the numbers only as the bar, so a screen reader still gets them
              (a past event says who came in its line) */}
          {isOccupancyHidden ||
          (variant === "row" && (status?.kind === "past" || status?.kind === "not-held")) ? null : (
            <>
              {/* the row card and a phone show the numbers only to a screen reader — without
                  „chybí N“ when the line already starts with it (DESIGN.md › Occupancy in words) */}
              <span
                className={cn(
                  "truncate text-caption font-medium text-muted-foreground",
                  {
                    row: "sr-only",
                    grid: null,
                    responsive: rowLead ? "hidden md:inline" : "max-md:sr-only",
                  }[variant],
                )}
              >
                {variant === "row" && rowLead ? occupancyBesideBadge(event) : cardNumbers}
              </span>
              {variant === "responsive" && rowLead ? (
                <span className="sr-only md:hidden">{occupancyBesideBadge(event)}</span>
              ) : null}
            </>
          )}
          {/* a cancelled, past or running event no longer fills up (#272) */}
          {!hasBar ||
          isOccupancyHidden ||
          isCancelled ||
          shownStatus.kind === "past" ||
          shownStatus.kind === "not-held" ||
          shownStatus.kind === "in-progress" ? null : (
            <CapacityBar
              variant="compact"
              approvedCount={event.approvedCount}
              offAppCount={event.offAppCount}
              minParticipants={event.minParticipants}
              maxParticipants={event.maxParticipants}
              missingToMin={event.missingToMin}
              freeSpots={event.freeSpots}
              isFull={event.isFull}
              className={
                {
                  row: "min-w-[min(4rem,100%)] flex-1",
                  grid: "basis-full",
                  responsive: "min-w-[min(4rem,100%)] flex-1 md:basis-full",
                }[variant]
              }
            />
          )}
        </div>
      </div>
    </article>
  )
}

/**
 * The signed-in viewer's own role in the event (QA-06, N43), where the card says it: not where
 * the badge already is the user's place (Moje), nor once the event is over or cancelled.
 */
function viewerRoleShown(event: CardEvent, status?: BadgeStatus): PublicEvent["viewerRole"] {
  const isShown =
    event.status !== "cancelled" &&
    !["going", "pending", "waitlisted", "cancelled", "past", "not-held"].includes(
      status?.kind ?? "",
    )
  return isShown ? event.viewerRole : undefined
}

/** My own event with a paid placement running: the tags with the dates say it. */
const hasPlacementEnd = (event: CardEvent): boolean =>
  event.status !== "cancelled" && Boolean(event.promotedUntil ?? event.recommendedUntil)

type EventProperty = { label: string; icon: LucideIcon }

/**
 * What the event is like, one quiet line under where and when (N43, DESIGN.md › Card tags):
 * paid placement — „Promováno“ to the viewer (#104), else „Topováno“ (#69), one is enough, and
 * never hidden (team 17. 11.) — and „Jen pro členy“ from the data (QA-13), never from the title.
 * Its organizer gets the placement with its end instead (`PlacementTags`).
 */
function eventProperties(event: CardEvent): EventProperty[] {
  const properties: EventProperty[] = []
  if (event.status !== "cancelled" && !hasPlacementEnd(event)) {
    if (event.isRecommended) properties.push({ label: "Promováno", icon: Sparkles })
    else if (event.isPromoted) properties.push({ label: "Topováno", icon: TrendingUp })
  }
  if (event.membersOnly || event.visibility === "members") {
    properties.push({ label: "Jen pro členy", icon: Lock })
  }
  return properties
}

function EventProperties({ properties }: { properties: EventProperty[] }) {
  // not a list: it would add items to the list of cards around it
  return (
    <p
      data-slot="event-properties"
      className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted-foreground"
    >
      {properties.map(({ label, icon: Icon }, index) => (
        <span
          key={label}
          className="flex items-center gap-1"
        >
          <Icon
            aria-hidden
            className="size-3.5 shrink-0"
          />
          {index > 0 ? <span className="sr-only">, </span> : null}
          {label}
        </span>
      ))}
    </p>
  )
}

/**
 * „ · 22,7 km“ at the end of a card's line, never the part cut off (#299): the place before it
 * gives way.
 */
function Distance({ km }: { km: string }) {
  return (
    <span className="shrink-0 whitespace-nowrap">
      {"\u00a0· "}
      {km}
    </span>
  )
}
