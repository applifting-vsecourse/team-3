import { Fragment, type ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { Ban, ExternalLink, EyeOff, RefreshCw } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ActivityPhoto } from "@/components/ActivityPhoto/ActivityPhoto"
import { BackLink, type BackLinkProps } from "@/components/BackLink/BackLink"
import type { Crumb } from "@/components/Breadcrumbs/Breadcrumbs"
import { CapacityBar } from "@/components/CapacityBar/CapacityBar"
import { DateTile } from "@/components/DateTile/DateTile"
import { HappeningStamp } from "@/components/HappeningStamp/HappeningStamp"
import { mapAppLinks } from "@/components/map/mapAppLinks"
import { MapView } from "@/components/map/MapView"
import { BandActivity } from "@/components/PageBand/BandActivity"
import { PageBand } from "@/components/PageBand/PageBand"
import { SubBar } from "@/components/PageBand/SubBar"
import { PersonRow } from "@/components/PersonRow/PersonRow"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { photoOf } from "@/lib/image"
import {
  gatheredLabel,
  missedMinimumLabel,
  occupancyInBand,
  takenCount,
  wasHeld,
} from "@/lib/occupancy"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { AddToCalendar } from "@/features/events/components/AddToCalendar"
import { EventFacts } from "@/features/events/components/EventFacts"
import { EventParticipants } from "@/features/events/components/EventParticipants"
import { toPin } from "@/features/events/components/EventsMap"
import {
  SaveEventToggle,
  type SaveEventToggleProps,
} from "@/features/events/components/SaveEventToggle"
import { ShareEventButton } from "@/features/events/components/ShareEventButton"
import {
  eventDateParts,
  formatEventStart,
  isEventOver,
  placeName,
} from "@/features/events/lib/formatEvent"
import { shareNudge } from "@/features/events/lib/shareNudge"

export type EventBack = Omit<BackLinkProps, "isIconOnlyOnMobile">

/** Back to the list of events — the detail and its loading or error states (the page too). */
export const EVENTS_BACK: EventBack = {
  to: ROUTES.events,
  fallbackLabel: "Všechny akce",
  label: "Akce",
}

/**
 * Where the event sits (N27): a group's event under its group, any other under Akce — the
 * event itself is the title right under them.
 */
export function eventCrumbs(event: Pick<EventDetail, "group">): Crumb[] {
  return event.group
    ? [
        { label: "Skupiny", to: ROUTES.groups },
        { label: event.group.name, to: ROUTES.groupDetail, params: { groupId: event.group.id } },
      ]
    : [{ label: "Akce", to: ROUTES.events }]
}

type EventDetailViewProps = {
  event?: EventDetail
  isLoading?: boolean
  /** Unknown, deactivated or deleted (API 404): one page for all, nobody learns a deactivated one exists (#308). */
  isNotFound?: boolean
  error?: Error
  onRetry?: () => void
  /** The join / leave action (B-032): in the panel on desktop, in the bar above the navigation on a phone; the page builds it. */
  participation?: ReactNode
  /** The organizer's and the superadmin's actions in the panel, „Zopakovat akci“ (#534), „Deaktivovat“ (#308); the page builds them. */
  organizerActions?: ReactNode
  /** „Upravit akci“ beside the title in the band (N39); the page builds it. */
  editAction?: ReactNode
  /** „Zrušit akci“ alone at the bottom of the content (N39, #52); the page builds it. */
  cancelSection?: ReactNode
  /** For tests; the event is over once its end (or, without one, its start) is past it. */
  now?: Date
  /** For a group's event, the group's card and admins under „Pořádá“ (A-05g); the page builds it. */
  organizerGroup?: ReactNode
  /** The signed-in viewer, shown first as „Ty“ in „Kdo jde“ (Figma A-05c). */
  viewerId?: string | null
  /** „Zprávy od organizátora“ between „O akci“ and „Kdo jde“ (#176, Figma A-05c); the page builds it. */
  messages?: ReactNode
  /** „Uložit akci“ beside sharing (PO-07, #546), where the page offers it (`canSaveEvent`). */
  save?: SaveEventToggleProps
  /** „Nahlásit akci“ (#542): quiet, at the very bottom of the content; the page decides who gets it. */
  report?: ReactNode
  /**
   * The organizer's „Správa akce“ (#557, PO 29. 11.): the requests, the participants and the
   * ratings, in place of „Kdo jde“; only for who manages the event, the page builds it.
   */
  management?: ReactNode
  /**
   * „Podobné akce“ (#351, Figma A-05v/A-05vd): under „Pořádá“ (and the organizer's „Zrušit akci“,
   * which stays by the management), before „Nahlásit“, in the main column; the page builds it.
   */
  similar?: ReactNode
  /** The action already shares the link (the organizer's next step, #557): no second „Sdílet“. */
  isShareInAction?: boolean
}

/**
 * The event detail (Figma A-05, desktop A-05d; B-026): what, when, where, who
 * organizes it and who is coming. The dark green band holds the activity and
 * the title, and on desktop one line with when, where and how full it is; the
 * activity's photo with the date tile sits above the band on a phone and at
 * the top of the content on desktop. Then the capacity, the facts and the map:
 * desktop puts those in a panel on the right with the action; a phone keeps
 * the action in a bar above the bottom navigation, so it stays in sight (#42).
 * A cancelled event keeps its detail (shared links still work) with the
 * reason (#52).
 */
export function EventDetailView({
  event,
  isLoading,
  isNotFound,
  error,
  onRetry,
  participation,
  organizerActions,
  editAction,
  cancelSection,
  now = new Date(),
  organizerGroup,
  viewerId,
  messages,
  save,
  report,
  management,
  similar,
  isShareInAction = false,
}: EventDetailViewProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)

  if (isNotFound) {
    return (
      <StatePage isDesktop={isDesktop}>
        <EventNotFound />
      </StatePage>
    )
  }

  if (error) {
    return (
      <StatePage isDesktop={isDesktop}>
        <h1 className="sr-only">Detail akce</h1>
        <Alert variant="destructive">
          <AlertTitle>Akci se nepodařilo načíst</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-3">
            {/* ky's message is a URL and a status code; it stays in the console */}
            <span>Zkontroluj připojení a zkus to znovu.</span>
            {onRetry ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onRetry}
              >
                <RefreshCw className="size-4" />
                Zkusit znovu
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      </StatePage>
    )
  }

  if (isLoading || !event) {
    return (
      <StatePage isDesktop={isDesktop}>
        <EventDetailSkeleton isDesktop={isDesktop} />
      </StatePage>
    )
  }

  const isCancelled = event.status === "cancelled"
  // only the superadmin gets a deactivated event (#308); everyone else a 404
  const isHidden = event.status === "hidden"
  // the minimum is reached, so the event happens (DESIGN.md › Koná se stamp); a past one
  // says „Proběhlo“ instead (Figma A-05h)
  const isOver = isEventOver(event, now)
  const isHappening = !isCancelled && !isOver && event.missingToMin === 0
  // a participant of an event short of its minimum: sharing is the next step (PO-06, #533), so
  // the share button becomes the main one — in the panel on desktop, in the bar on a phone,
  // which then drops the top bar's „Sdílet“ as the management does (#371)
  const isShareNudged = shareNudge(event, now) !== null
  // Figma A-05d, A-05c: „Ne 25. 10. · 18:00 · Tělocvična ZŠ Na Pankráci · Praha 4 · do minima chybí 1“
  const line = [
    formatEventStart(event.startsAt),
    placeName(event.address),
    event.locality.name,
    isCancelled ? "akce je zrušená" : isOver ? null : occupancyInBand(event),
  ]
    .filter(Boolean)
    .join(" · ")
  const band = (
    <PageBand
      variant="detail"
      breadcrumbs={eventCrumbs(event)}
      title={event.title}
      action={editAction}
      eyebrow={
        <BandActivity
          activity={event.activity}
          listOf="events"
        />
      }
      description={
        <>
          {/* before the line on desktop (A-05c); under the title on a phone (A-05) */}
          {isHappening && isDesktop ? <HappeningStamp className="mr-3 align-middle" /> : null}
          {line}
        </>
      }
    >
      {isHappening && !isDesktop ? <HappeningStamp className="self-start" /> : null}
    </PageBand>
  )
  const capacity = isCancelled ? (
    // instead of the capacity: „Chybí ještě 2“ would read as if it still happens
    // (Figma A-05 · Stavy › Zrušená akce, Alert Destructive)
    <Alert variant="destructive">
      <Ban />
      <AlertTitle>Akce je zrušená</AlertTitle>
      {event.cancelReason ? (
        <AlertDescription className="whitespace-pre-line">{event.cancelReason}</AlertDescription>
      ) : null}
    </Alert>
  ) : isOver ? (
    // instead of the bar, how it ended (Figma A-05h, #61): „Proběhlo · Sešlo se 5 lidí“, or
    // below its minimum „Nekonalo se · Do minima chyběli 2 lidé“
    <div className="flex items-center gap-2">
      <StatusBadge status={{ kind: wasHeld(event) ? "past" : "not-held" }} />
      <span className="text-sm text-muted-foreground">
        {wasHeld(event) ? gatheredLabel(takenCount(event)) : missedMinimumLabel(event)}
      </span>
    </div>
  ) : (
    <CapacityBar
      // a phone has no panel: the bar lies on the page
      surface={isDesktop ? "card" : "background"}
      approvedCount={event.approvedCount}
      offAppCount={event.offAppCount}
      minParticipants={event.minParticipants}
      maxParticipants={event.maxParticipants}
      missingToMin={event.missingToMin}
      freeSpots={event.freeSpots}
      isFull={event.isFull}
    />
  )
  // what nobody but the superadmin sees: the event is out of every list (#308)
  // a state, not an error: info tone (review #380), with the reason it was deactivated
  const hiddenNotice = isHidden ? (
    <Alert variant="info">
      <EyeOff />
      <AlertTitle>Akce je deaktivovaná</AlertTitle>
      <AlertDescription className="flex flex-col gap-1">
        {event.hiddenReason ? (
          <p className="whitespace-pre-line">Důvod: {event.hiddenReason}</p>
        ) : null}
        <p>
          Zmizela z výpisu, mapy, úvodní stránky i z Moje akce. Vidíš ji jen ty jako správce
          HobbyHubu, ostatním se na odkazu ukáže, že akce není dostupná.
        </p>
        {event.hiddenWithGroup ? (
          <p>
            Deaktivovaná je i její skupina, takže akci teď obnovit nejde. Skupinu obnovíš v historii
            zásahů.
          </p>
        ) : null}
      </AlertDescription>
    </Alert>
  ) : null
  const facts = <EventFacts event={event} />
  // #373 (PO 26. 11.): a map to look around in, not a picture — the page still scrolls over
  // it — and the way to a map app for directions
  const map = (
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
              ...(isCancelled ? { variant: "default" as const } : {}),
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
  // PO-05: for a plan still ahead; who goes gets it as the panel's main button
  const calendar =
    !isCancelled && !isHidden && event.startsAt > now ? (
      <AddToCalendar
        event={event}
        isProminent={event.myParticipation === "approved"}
      />
    ) : null
  const organizer = (
    <EventOrganizer
      event={event}
      group={organizerGroup}
    />
  )
  const about = event.description ? (
    <section className="flex flex-col gap-2">
      <h2 className="type-card-heading">O akci</h2>
      <p className="text-body whitespace-pre-line">{event.description}</p>
    </section>
  ) : null
  // without the names (#174) the count and when the names show (Figma A-05, A-05d)
  const date = eventDateParts(event.startsAt)
  const photo = (
    <ActivityPhoto
      slug={event.activity.slug}
      photo={photoOf(event)}
      // a poster carries its programme: the organizer's own image opens whole (QA-A194)
      fullLabel={event.imageKey ? `Obrázek akce ${event.title}` : undefined}
    >
      <DateTile
        weekday={date.weekday}
        day={date.day}
        time={date.time}
        size="l"
        className="absolute bottom-4 left-4"
      />
    </ActivityPhoto>
  )
  // a cancelled event still shows who was coming to those who get the names (#43, #183);
  // there is just nothing to promise about names to anyone else
  // the organizer's own lists stand in for it (#557)
  const participants =
    management ??
    (isCancelled && !event.participants ? null : (
      <EventParticipants
        approvedCount={event.approvedCount}
        offAppCount={event.offAppCount}
        maxParticipants={event.maxParticipants}
        participants={event.participants}
        isWaitingForApproval={event.myParticipation === "pending"}
        viewerId={viewerId}
        isClosed={isCancelled || isOver}
        isFull={event.isFull}
        // a cancelled event never took place: no „Kdo byl“, it keeps who had signed up
        isOver={isOver && !isCancelled}
        // nor one over below its minimum, „Nekonalo se“ (QA-A036)
        isNotHeld={isOver && !isCancelled && !wasHeld(event)}
      />
    ))

  // Figma lays the two out differently (as the group page, A-08 / A-08d), so
  // each gets its own order rather than one order bent by the grid.
  if (isDesktop) {
    return (
      <>
        {band}
        <div className={PAGE}>
          <article className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-12">
            <div className="flex flex-col gap-6">
              {photo}
              {about}
              {messages}
              {participants}
              {organizer}
              {cancelSection}
              {similar}
              {report}
            </div>
            {/* Figma: Panel akce — the buttons first, „Sdílet odkaz“ among them, the action's
                note last (A-05d, A-05ad): the action's column is laid into the panel's */}
            <section
              aria-label="Termín, místo a účast"
              className={cn(
                "flex w-100 flex-col gap-4 rounded-2xl border border-card-border bg-card p-6 text-card-foreground [&_[data-slot=participation-note]]:order-last [&>[data-slot=participation]]:contents",
                // the main „Sdílet odkaz“ before the ghost „Odhlásit se“ (review #538)
                isShareNudged && "[&_[data-participation=leave]]:order-last",
              )}
            >
              {hiddenNotice}
              {capacity}
              {facts}
              {map}
              {participation}
              {calendar}
              {/* „Uložit akci“ beside „Sdílet odkaz“ (PO-07, #546); when the organizer's next step
                  already shares the link (#557), the bookmark stays on its own */}
              <div className="flex gap-2 empty:hidden">
                {isShareInAction ? null : (
                  <ShareEventButton
                    event={event}
                    label="Sdílet odkaz"
                    variant={isShareNudged ? "default" : undefined}
                    className="flex-1"
                  />
                )}
                {save ? (
                  <SaveEventToggle
                    {...save}
                    placement="panel"
                  />
                ) : null}
              </div>
              {organizerActions}
            </section>
          </article>
        </div>
      </>
    )
  }

  return (
    <>
      {/* Figma Header/Sub: back, what the page is and „Sdílet“; the photo comes before the band */}
      <SubBar
        back={EVENTS_BACK}
        label="Detail akce"
        action={
          <>
            {save ? (
              <SaveEventToggle
                {...save}
                placement="bar"
              />
            ) : null}
            {isShareInAction || isShareNudged ? null : (
              <ShareEventButton
                event={event}
                label="Sdílet"
                isInBar
              />
            )}
          </>
        }
      />
      {photo}
      {band}
      <article className="flex flex-col gap-5 px-4 pt-5">
        <section
          aria-label="Termín, místo a účast"
          className="flex flex-col gap-5"
        >
          {hiddenNotice}
          {capacity}
          {facts}
          {map}
          {calendar}
          {organizerActions}
        </section>
        {about}
        {messages}
        {participants}
        {organizer}
        {cancelSection}
        {similar}
        {report}
        {/* Figma: Lišta s akcí — above the bottom navigation, it stays while
            scrolling; empty (a cancelled event for a visitor) it isn't drawn */}
        <div
          data-toast-clear
          className={cn(
            "sticky bottom-16 -mx-4 border-t border-border bg-background px-4 py-3 empty:hidden",
            // below the minimum (PO-06, #533, review #538): the state on its line, then one row —
            // the main „Sdílet odkaz“ first, „Odhlásit se“ a ghost beside it — so the bar stays
            // as short as the #469 bar with two lines, every target 40 px tall
            isShareNudged &&
              "flex flex-wrap items-center gap-x-2 gap-y-3 [&_[data-participation=leave]]:order-last [&_[data-participation=state]]:basis-full [&>[data-slot=participation]]:contents",
          )}
        >
          {participation}
          {isShareNudged ? (
            <ShareEventButton
              event={event}
              label="Sdílet odkaz"
              variant="default"
              className="flex-1"
            />
          ) : null}
        </div>
      </article>
    </>
  )
}

/**
 * Loading, an error or „not found“: the page's column with the way back, before there is a band.
 * On a phone the way back is the bar the detail will have (PO 26. 11., #447): the header doesn't
 * show first and then give way to it (the Header steps aside for a SubBar), nor when it fails
 * (review #448).
 */
function StatePage({ isDesktop, children }: { isDesktop: boolean; children: ReactNode }) {
  return (
    <>
      {isDesktop ? null : (
        <SubBar
          back={EVENTS_BACK}
          label="Detail akce"
        />
      )}
      <div className={cn(PAGE, "gap-4")}>
        {isDesktop ? <BackLink {...EVENTS_BACK} /> : null}
        {children}
      </div>
    </>
  )
}

/**
 * Figma: „Pořádá“ and a Person row ending with a hairline, as „Spravuje“ on
 * a group. A group's event (A-05g, B-055) has the group's card, linking to
 * its page, and under it who runs the group.
 */
function EventOrganizer({ event, group }: { event: EventDetail; group?: ReactNode }) {
  if (event.group) {
    return (
      <section
        aria-labelledby="event-organizer"
        className="flex flex-col gap-2"
      >
        <h2
          id="event-organizer"
          className="text-caption font-medium text-muted-foreground"
        >
          Pořádá
        </h2>
        {group ?? (
          // until the group loads (or if it doesn't), its name still leads to it
          <Link
            to="/skupiny/$groupId"
            params={{ groupId: event.group.id }}
            className="rounded-2xl border border-card-border bg-card p-3 font-semibold text-card-foreground hover:border-foreground"
          >
            {event.group.name}
          </Link>
        )}
      </section>
    )
  }
  return (
    <section
      aria-labelledby="event-organizer"
      className="flex flex-col gap-1"
    >
      <h2
        id="event-organizer"
        className="text-caption font-medium text-muted-foreground"
      >
        Pořádá
      </h2>
      {/* N39: no line under the person (Figma Person row) */}
      <div className="py-3">
        {/* „Pořádá“ above already names the role, and every organizer has a
            verified e-mail (VerifiedUserGuard), so the second line says only
            what the viewer can't tell otherwise: who decides on a request.
            A verb, not „Organizátor“, so it fits any name (DESIGN.md › Copy).
            Figma's „Organizátor · ★ 4,5 (6 hodnocení)“ comes with the ratings (#66). */}
        <PersonRow
          name={event.organizer.nickname}
          fullName={event.organizer.fullName}
          userId={event.organizer.id}
          description={event.approvalMode === "approval" ? "Schvaluje žádosti o účast" : undefined}
        />
      </div>
    </section>
  )
}

function EventNotFound() {
  return (
    <section className="flex flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Akce není dostupná</h1>
      {/* the same for an unknown and a deactivated event (#308): nobody learns which */}
      <p className="text-muted-foreground">Odkaz je neplatný, nebo akce už není k dispozici.</p>
      <Button
        asChild
        className="mt-3"
      >
        <Link to={ROUTES.events}>Prohlédnout akce</Link>
      </Button>
    </section>
  )
}

function EventDetailSkeleton({ isDesktop }: { isDesktop: boolean }) {
  const heading = (
    <div className="flex flex-col gap-5">
      <Skeleton className="size-16 rounded-lg" />
      <Skeleton className="h-9 w-3/4" />
    </div>
  )
  const panel = (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-2 w-full rounded-full" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-10 w-full" />
      {/* the map is 224 px (#373) */}
      <Skeleton className="h-56 rounded-lg" />
    </div>
  )
  return (
    <div
      aria-busy
      aria-label="Načítám akci"
      className={
        isDesktop ? "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-12" : "flex flex-col gap-5"
      }
    >
      <h1 className="sr-only">Detail akce</h1>
      {heading}
      {isDesktop ? (
        <div className="w-100 rounded-2xl border border-card-border p-6">{panel}</div>
      ) : (
        panel
      )}
    </div>
  )
}
