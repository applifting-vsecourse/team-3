import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { RefreshCw } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { HTTPError } from "@/lib/api-client"
import { REPORT_REASON_LABELS } from "@/lib/reportReasons"

import {
  adminReportsQueryOptions,
  type AdminReport,
  type QueuePerson,
  type RatingWords,
} from "@/features/admin/api/adminApi"
import { ResolveReportDialog } from "@/features/admin/components/ResolveReportDialog"
import { useResolveReport } from "@/features/admin/hooks/useResolveReport"

const dateFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: "Europe/Prague",
  day: "numeric",
  month: "numeric",
  year: "numeric",
})

/** A 4xx answer says why in its own words; only the rest is the connection or the server. */
const isRefused = (error: Error): error is HTTPError =>
  error instanceof HTTPError && error.response.status < 500

const reasonLabel = (reason: AdminReport["reason"]): string =>
  reason === "fraud" ? REPORT_REASON_LABELS.spam : REPORT_REASON_LABELS[reason]

const KIND: Record<AdminReport["targetType"], string> = {
  event: "Akce",
  user: "Uživatel",
  group: "Skupina",
  rating: "Hodnocení",
  participant_rating: "Hodnocení",
}

const GONE: Record<"event" | "user" | "group", string> = {
  event: "už neexistuje",
  user: "účet je zrušený",
  group: "už neexistuje",
}

const LINK = "underline-offset-4 hover:underline"

/** A person's profile, or just the name once it is „nenalezeno“ (blocked or deleted). */
function Person({ person }: { person: QueuePerson }) {
  return person.isGone ? (
    <>{person.name}</>
  ) : (
    <Link
      to={ROUTES.userProfile}
      params={{ userId: person.id }}
      className={LINK}
    >
      {person.name}
    </Link>
  )
}

function EventLink({ event }: { event: { id: string; title: string } }) {
  return (
    <Link
      to={ROUTES.eventDetail}
      params={{ eventId: event.id }}
      className={LINK}
    >
      {event.title}
    </Link>
  )
}

/** What the queue's „Vyřešit“ names: the title or the name, a rating by its event. */
const targetName = (report: AdminReport): string => {
  if (report.targetLabel === null) return "nahlášení"
  if (report.rating) return `hodnocení · ${report.targetLabel}`
  return report.targetLabel
}

/**
 * What was reported, one click from where to act (PO 1. 12.: „aby se to všechno propojilo“):
 * the event's detail, the user's profile, the group's page, or a line once it is gone. A blocked
 * user's profile is „nenalezeno“ (review #545): the name with „zablokovaný“, no link. A
 * deactivated event or group keeps its link: the superadmin opens it and can put it back.
 */
function Target({ report }: { report: AdminReport }) {
  const kind = KIND[report.targetType]
  const label = report.targetLabel
  if (report.targetType === "rating" || report.targetType === "participant_rating") {
    return (
      <RatingTarget
        rating={report.rating}
        reported={report.reported}
      />
    )
  }
  if (label === null) {
    return (
      <p className="font-semibold">
        {kind} · {GONE[report.targetType]}
      </p>
    )
  }
  if (report.targetState === "blocked") {
    return (
      <p className="font-semibold">
        {kind} · {label} · zablokovaný
      </p>
    )
  }
  const link =
    report.targetType === "event" ? (
      <EventLink event={{ id: report.targetId, title: label }} />
    ) : report.targetType === "group" ? (
      <Link
        to={ROUTES.groupDetail}
        params={{ groupId: report.targetId }}
        className={LINK}
      >
        {label}
      </Link>
    ) : (
      <Link
        to={ROUTES.userProfile}
        params={{ userId: report.targetId }}
        className={LINK}
      >
        {label}
      </Link>
    )
  return (
    <p className="font-semibold">
      {kind} · {link}
      {report.targetState === "deactivated"
        ? report.targetType === "group"
          ? " · neaktivní"
          : " · deaktivovaná"
        : null}
    </p>
  )
}

const stars = (words: RatingWords): string =>
  words.organizerStars === null
    ? `★ ${words.stars}`
    : `akce ★ ${words.stars} · organizátor ★ ${words.organizerStars}`

/** Stars and the author's words, whole: what the superadmin decides about. */
function Words({ label, words }: { label?: string; words: RatingWords }) {
  return (
    <p className="text-sm break-words whitespace-pre-line">
      {label ? <span className="text-muted-foreground">{label} </span> : null}
      {stars(words)}
      {words.comment ? ` „${words.comment}“` : " · bez komentáře"}
    </p>
  )
}

const isSame = (a: RatingWords, b: RatingWords): boolean =>
  a.stars === b.stars && a.organizerStars === b.organizerStars && a.comment === b.comment

/**
 * A reported rating (#67): about whom — the participant's profile when the rating is on it (a
 * public event), or the event — then who wrote it and the text itself, so the decision needs no second page.
 * The author may edit it for 14 days: when it changed since, „Nahlášeno:“ is what was reported
 * and „Teď:“ what it says now; a deleted one keeps what was reported. The author's profile is
 * where blocking is.
 */
function RatingTarget({
  rating,
  reported,
}: {
  rating: AdminReport["rating"]
  reported: AdminReport["reported"]
}) {
  if (!rating) {
    return (
      <>
        <p className="font-semibold">Hodnocení už neexistuje</p>
        {reported ? (
          <Words
            label="Nahlášeno:"
            words={reported}
          />
        ) : null}
      </>
    )
  }
  const hasChanged = reported !== null && !isSame(reported, rating)
  return (
    <>
      <p className="font-semibold">
        Hodnocení ·{" "}
        {rating.participant ? (
          <>
            účastníka{" "}
            {rating.isOnPublicProfile ? (
              <Person person={rating.participant} />
            ) : (
              // a members-only or private event's rating isn't on the profile (review #605):
              // the event below is where it is
              rating.participant.name
            )}
          </>
        ) : (
          <>
            akce <EventLink event={rating.event} />
          </>
        )}
      </p>
      <p className="text-sm">
        {hasChanged ? null : `${stars(rating)} · `}od <Person person={rating.author} />
        {rating.participant ? (
          <>
            {" "}
            · <EventLink event={rating.event} />
          </>
        ) : null}
      </p>
      {hasChanged ? (
        <>
          <Words
            label="Nahlášeno:"
            words={reported}
          />
          <Words
            label="Teď:"
            words={rating}
          />
        </>
      ) : rating.comment ? (
        <p className="text-sm break-words whitespace-pre-line">„{rating.comment}“</p>
      ) : (
        // stars alone (#67): reported as they are
        <p className="text-sm text-muted-foreground">bez komentáře</p>
      )}
    </>
  )
}

/**
 * „Nahlášení“ in Správa HobbyHubu (#542, B-062, #67): the open reports, oldest first, each with
 * what was reported — an event, a user, a group or a rating with its text — why, the note and who
 * reported it (only the superadmin sees that), and „Vyřešit“ (how it ended and why, #596). Acting on it — deactivating,
 * blocking — happens on the detail or the profile the queue links to.
 */
export function AdminReports({ viewerId }: { viewerId: string }) {
  const query = useQuery(adminReportsQueryOptions(viewerId))
  const resolve = useResolveReport()
  const reports = query.data?.reports

  return (
    <section
      aria-labelledby="admin-reports"
      className="flex flex-col gap-3"
    >
      <h2
        id="admin-reports"
        className="type-card-heading"
      >
        {query.data ? `Nahlášení (${query.data.openCount})` : "Nahlášení"}
      </h2>
      {query.data && query.data.openCount > query.data.reports.length ? (
        <p className="text-sm text-muted-foreground">
          Zobrazeno nejstarších {query.data.reports.length}. Další se ukážou, až tyhle vyřešíš.
        </p>
      ) : null}
      {query.error ? (
        <Alert variant="destructive">
          <AlertTitle>Nahlášení se nepodařilo načíst</AlertTitle>
          {isRefused(query.error) ? (
            <AlertDescription>{query.error.message}</AlertDescription>
          ) : (
            <AlertDescription className="flex items-center justify-between gap-3">
              <span>Zkontroluj připojení a zkus to znovu.</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void query.refetch()}
              >
                <RefreshCw className="size-4" />
                Zkusit znovu
              </Button>
            </AlertDescription>
          )}
        </Alert>
      ) : !reports ? (
        <div
          className="flex flex-col gap-3"
          aria-busy
          aria-label="Načítám nahlášení"
        >
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : reports.length === 0 ? (
        <p className="text-muted-foreground">
          Nic nečeká. Co lidé nahlásí u akce, profilu, skupiny nebo hodnocení, objeví se tady.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {reports.map((report) => (
            <li
              key={report.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <Target report={report} />
                <p className="text-sm">{reasonLabel(report.reason)}</p>
                {report.note ? (
                  // „Poznámka“: the reporter's words, apart from a reported rating's text
                  <p className="text-sm break-words whitespace-pre-line">
                    <span className="text-muted-foreground">Poznámka: </span>
                    {report.note}
                  </p>
                ) : null}
                <p className="text-sm text-muted-foreground">
                  Kdo nahlásil: {report.reporter.name} · {dateFormat.format(report.createdAt)}
                </p>
              </div>
              <ResolveReportDialog
                targetName={targetName(report)}
                // a target that is gone (a deleted event or rating) counts as dealt with
                canAct={report.targetLabel === null || report.targetState !== "active"}
                isPending={resolve.isPending && resolve.variables?.reportId === report.id}
                onSubmit={(outcome, note) =>
                  resolve.mutateAsync(
                    { reportId: report.id, outcome, note },
                    {
                      onSuccess: () =>
                        toast.success(
                          outcome === "dismissed"
                            ? "Nahlášení je zamítnuté."
                            : "Nahlášení je vyřešené.",
                        ),
                      onError: (error) => toast.error(error.message),
                    },
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
