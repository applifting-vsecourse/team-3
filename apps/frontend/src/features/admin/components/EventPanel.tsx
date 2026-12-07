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
  InterventionHistory,
  PanelSection,
  PanelShell,
  PanelState,
  reasonsSummary,
  ReportQuotes,
} from "@/features/admin/components/PanelParts"
import {
  countLabel,
  dateLabel,
  eventDateLabel,
  eventOccupancy,
  eventStatus,
  shortDateLabel,
  type DirectorySearch,
} from "@/features/admin/lib/directory"

type EventPanelProps = {
  viewerId: string
  eventId: string
  search: DirectorySearch
  /** Deaktivovat akci / Obnovit akci: the events feature's dialogs, from the route. */
  actions: (event: AdminEventDetail) => ReactNode
}

/**
 * An event's panel in „Akce a lidé“ (#353, Figma S-02d): the facts, who organizes it, the open
 * reports with what people wrote, the intervention and its history. Deciding the reports
 * themselves stays in Nahlášení (#71).
 */
export function EventPanel({ viewerId, eventId, search, actions }: EventPanelProps) {
  const query = useQuery(adminEventDetailQueryOptions(viewerId, eventId))
  const event = query.data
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
              <p className="text-sm">
                Rozhodneš o nich v záložce{" "}
                <Link
                  to={ROUTES.admin}
                  className="underline underline-offset-4"
                >
                  Nahlášení
                </Link>
                .
              </p>
            </PanelSection>
          ) : null}
          {event.status === "cancelled" ? null : (
            <PanelSection title="Zásah">
              {/* restoring it now leaves an event nobody runs: the organizer can't sign in
                  (review #676, README: actions come back one by one after unblocking) */}
              {event.organizerBlocked ? (
                <p className="text-sm text-muted-foreground">
                  {event.status === "hidden"
                    ? "Organizátor je zablokovaný. Akci obnov, až ho odblokuješ, jinak ji nebude mít kdo spravovat."
                    : "Organizátor je zablokovaný."}
                </p>
              ) : null}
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
