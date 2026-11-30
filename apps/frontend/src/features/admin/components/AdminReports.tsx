import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Check, Loader2, RefreshCw } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { HTTPError } from "@/lib/api-client"
import { REPORT_REASON_LABELS } from "@/lib/reportReasons"

import { adminReportsQueryOptions, type AdminReport } from "@/features/admin/api/adminApi"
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

/**
 * What was reported: the event's detail or the user's profile, or a line once it is gone. A
 * blocked user's profile is „nenalezeno“ (review #545): the name with „zablokovaný“, no link.
 */
function Target({ report }: { report: AdminReport }) {
  const kind = report.targetType === "event" ? "Akce" : "Uživatel"
  if (report.targetBlocked && report.targetLabel !== null) {
    return (
      <p className="font-semibold">
        {kind} · {report.targetLabel} · zablokovaný
      </p>
    )
  }
  if (report.targetLabel === null) {
    return (
      <p className="font-semibold">
        {kind} · {report.targetType === "event" ? "už neexistuje" : "účet je zrušený"}
      </p>
    )
  }
  return (
    <p className="font-semibold">
      {kind} ·{" "}
      {report.targetType === "event" ? (
        <Link
          to={ROUTES.eventDetail}
          params={{ eventId: report.targetId }}
          className="underline-offset-4 hover:underline"
        >
          {report.targetLabel}
        </Link>
      ) : (
        <Link
          to={ROUTES.userProfile}
          params={{ userId: report.targetId }}
          className="underline-offset-4 hover:underline"
        >
          {report.targetLabel}
        </Link>
      )}
    </p>
  )
}

/**
 * „Nahlášení“ in Správa HobbyHubu (#542, B-062): the open reports, oldest first, each with what
 * was reported, why, the note and who reported it (only the superadmin sees that), and
 * „Vyřešeno“. Acting on it — deactivating, blocking — happens on the detail or the profile.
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
          Nic nečeká. Co lidé nahlásí z detailu akce nebo z profilu, objeví se tady.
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
                  <p className="text-sm break-words whitespace-pre-line">{report.note}</p>
                ) : null}
                <p className="text-sm text-muted-foreground">
                  Kdo nahlásil: {report.reporter.name} · {dateFormat.format(report.createdAt)}
                </p>
              </div>
              <Button
                variant="outline"
                disabled={resolve.isPending}
                aria-label={`Vyřešeno: ${report.targetLabel ?? "nahlášení"}`}
                onClick={() =>
                  resolve.mutate(report.id, {
                    onSuccess: () => toast.success("Nahlášení je vyřešené."),
                    onError: (error) => toast.error(error.message),
                  })
                }
              >
                {resolve.isPending && resolve.variables === report.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Check />
                )}
                Vyřešeno
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
