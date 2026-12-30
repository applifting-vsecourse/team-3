import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { CalendarDays, UserRound } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { CardTag } from "@/components/CardTag/CardTag"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { Button } from "@/components/ui/button"

import {
  adminEventDetailQueryOptions,
  type AdminEventDetail,
} from "@/features/admin/api/directoryApi"
import {
  countLabel,
  dateLabel,
  eventDateLabel,
  eventOccupancy,
  eventStatus,
  shortDateLabel,
  type DirectorySearch,
} from "@/features/admin/lib/directory"
import { reasonsSummary } from "@/features/admin/lib/reasonsSummary"

import { InterventionHistory } from "./InterventionHistory"
import { PanelSection } from "./PanelSection"
import { PanelShell } from "./PanelShell"
import { PanelState } from "./PanelState"
import { ReportQuotes } from "./ReportQuotes"

type EventPanelProps = {
  viewerId: string
  eventId: string
  search: DirectorySearch
  /**
   * Deaktivovat akci / Obnovit akci: the events feature's dialogs, from the route; with open
   * reports on a published event also „Zamítnout“, as the reports' decision.
   */
  actions: (event: AdminEventDetail) => ReactNode
}

/**
 * Restoring a blocked organizer's event leaves an event nobody runs: the organizer can't sign in
 * (review #676, README: actions come back one by one after unblocking). Shown beside the
 * intervention wherever it is: in Zásah, or in the reports' decision.
 */
function BlockedOrganizerNote({ event }: { event: AdminEventDetail }) {
  if (!event.organizerBlocked) return null
  return (
    <p className="text-sm text-muted-foreground">
      {event.status === "hidden"
        ? "Organizátor je zablokovaný. Akci obnov, až ho odblokuješ, jinak ji nebude mít kdo spravovat."
        : "Organizátor je zablokovaný."}
    </p>
  )
}

/**
 * An event's panel in „Akce a lidé“ (#353, Figma S-02d): the facts, who organizes it, the open
 * reports with what people wrote, the intervention and its history. With open reports on a
 * published event the intervention is their decision, as in Nahlášení (#71): it answers them all.
 */
export function EventPanel({ viewerId, eventId, search, actions }: EventPanelProps) {
  const query = useQuery(adminEventDetailQueryOptions(viewerId, eventId))
  const event = query.data
  const hasReportDecision = event ? event.reports.length > 0 && event.status === "published" : false
  return (
    <PanelShell
      search={search}
      backLabel="Akce"
      kind={
        <>
          <CalendarDays
            aria-hidden
            className="size-4"
          />
          Akce
        </>
      }
    >
      {!event ? (
        <PanelState
          isLoading={query.isPending}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <h2 className="type-card-title">{event.title}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={{ kind: "moderation", ...eventStatus(event.status) }} />
            {event.openReports ? (
              <CardTag
                kind="reported"
                label={`${event.openReports.count} nahlášení`}
              />
            ) : null}
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <p>
              {eventDateLabel(event.startsAt)} · {event.address} · {eventOccupancy(event)} ·
              založeno {shortDateLabel(event.createdAt)}
            </p>
            <p className="text-muted-foreground">
              Pořádá {/* the organizer's own panel here, with what else they run */}
              <Link
                to={ROUTES.adminDirectory}
                search={{ typ: "lide", id: event.organizer.id }}
                className="text-foreground underline underline-offset-4"
              >
                {event.organizer.name}
              </Link>{" "}
              · účet od {dateLabel(event.organizerSince)} ·{" "}
              {countLabel(event.organizerEvents, ["akce", "akce", "akcí"])},{" "}
              {countLabel(event.organizerGroups, ["skupina", "skupiny", "skupin"])}
              {event.group ? ` · akce skupiny ${event.group.name}` : null}
            </p>
            {event.status === "cancelled" && event.cancelReason ? (
              <p className="text-muted-foreground">Zrušeno: {event.cancelReason}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              asChild
            >
              <Link
                to={ROUTES.eventDetail}
                params={{ eventId: event.id }}
              >
                <CalendarDays />
                Detail akce
              </Link>
            </Button>
            {event.organizerBlocked ? null : (
              <Button
                variant="ghost"
                asChild
              >
                <Link
                  to={ROUTES.userProfile}
                  params={{ userId: event.organizer.id }}
                >
                  <UserRound />
                  Profil organizátora
                </Link>
              </Button>
            )}
          </div>
          {event.reports.length > 0 ? (
            <PanelSection title={`Nahlášení (${event.reports.length})`}>
              <p className="text-sm text-muted-foreground">{reasonsSummary(event.reports)}</p>
              <ReportQuotes reports={event.reports} />
              {hasReportDecision ? (
                <div className="flex flex-col gap-3 pt-2">
                  <p className="text-caption font-semibold text-muted-foreground">
                    Rozhodnutí vyřídí{" "}
                    {event.reports.length === 1
                      ? "nahlášení"
                      : `všechna ${event.reports.length} nahlášení`}
                  </p>
                  <BlockedOrganizerNote event={event} />
                  {actions(event)}
                </div>
              ) : null}
            </PanelSection>
          ) : null}
          {event.status === "cancelled" || hasReportDecision ? null : (
            <PanelSection title="Zásah">
              <BlockedOrganizerNote event={event} />
              {actions(event)}
            </PanelSection>
          )}
          <PanelSection title="Historie zásahů">
            <InterventionHistory
              history={event.history}
              hasTarget={false}
              empty="Zatím žádný zásah."
            />
            {event.organizerHidden.length > 0 ? (
              <p className="text-sm text-muted-foreground">
                Organizátor:{" "}
                {countLabel(event.organizerHidden.length, [
                  "další deaktivovaná akce",
                  "další deaktivované akce",
                  "dalších deaktivovaných akcí",
                ])}{" "}
                ({event.organizerHidden.map((hidden) => hidden.title).join(", ")}).
              </p>
            ) : null}
          </PanelSection>
        </>
      )}
    </PanelShell>
  )
}
