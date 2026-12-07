import { useState, type ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { ArrowLeft, RefreshCw, X } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { REPORT_REASON_LABELS } from "@/lib/reportReasons"

import type { HistoryEntry, ReportQuote } from "@/features/admin/api/directoryApi"
import {
  INTERVENTION_LABELS,
  shortDateLabel,
  type DirectorySearch,
} from "@/features/admin/lib/directory"

const historyTime = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: "Europe/Prague",
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

const reasonLabel = (reason: string): string =>
  reason === "fraud"
    ? REPORT_REASON_LABELS.spam
    : (REPORT_REASON_LABELS[reason as keyof typeof REPORT_REASON_LABELS] ?? reason)

type PanelShellProps = {
  search: DirectorySearch
  /** „Akce“, „Uživatel“ with its icon. */
  kind: ReactNode
  /** The list the phone's back link returns to: „Akce“, „Lidé“. */
  backLabel: string
  children: ReactNode
}

/**
 * The panel beside the list on desktop and its own screen on a phone (Figma S-02d, S-02u): the
 * kind and × on desktop, the way back to the list on a phone.
 */
export function PanelShell({ search, kind, backLabel, children }: PanelShellProps) {
  const closed = { ...search, id: undefined }
  return (
    <div className="flex flex-col gap-4">
      <Link
        to={ROUTES.adminDirectory}
        search={closed}
        className="flex min-h-10 w-fit items-center gap-1.5 text-sm font-medium underline underline-offset-4 lg:hidden"
      >
        <ArrowLeft
          aria-hidden
          className="size-4"
        />
        {backLabel}
      </Link>
      <div className="hidden items-center justify-between gap-3 text-sm text-muted-foreground lg:flex">
        <span className="flex items-center gap-1.5">{kind}</span>
        <Button
          variant="ghost"
          size="icon"
          asChild
        >
          <Link
            to={ROUTES.adminDirectory}
            search={closed}
            aria-label="Zavřít panel"
          >
            <X />
          </Link>
        </Button>
      </div>
      {children}
    </div>
  )
}

/** Loading and error of a panel; its content when there is some. */
export function PanelState({
  isLoading,
  error,
  onRetry,
}: {
  isLoading: boolean
  error: Error | null
  onRetry: () => void
}) {
  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Detail se nepodařilo načíst</AlertTitle>
        <AlertDescription className="flex items-center justify-between gap-3">
          <span>{error.message}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
          >
            <RefreshCw className="size-4" />
            Zkusit znovu
          </Button>
        </AlertDescription>
      </Alert>
    )
  }
  if (isLoading) {
    return (
      <div
        className="flex flex-col gap-3"
        aria-busy
        aria-label="Načítám detail"
      >
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }
  return null
}

/** A section of a panel: a heading and what follows, separated by space, not lines. */
export function PanelSection({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 pt-2">
      <h3 className="type-card-heading">{title}</h3>
      {children}
    </section>
  )
}

/** How many quotes a panel shows before „Zobrazit další“ (Figma S-02d). */
const QUOTES_SHOWN = 2

/**
 * What people wrote (Figma S-01 „Co lidé napsali“): the note, or the reason without one. The
 * first two, the rest behind „Zobrazit další N“ (Figma S-02d), so the decision stays in sight.
 */
export function ReportQuotes({ reports }: { reports: ReportQuote[] }) {
  const [isAll, setIsAll] = useState(false)
  const hidden = isAll ? 0 : Math.max(0, reports.length - QUOTES_SHOWN)
  return (
    <>
      <QuoteList reports={hidden > 0 ? reports.slice(0, QUOTES_SHOWN) : reports} />
      {hidden > 0 ? (
        <Button
          variant="link"
          className="h-auto w-fit p-0 text-sm text-foreground underline underline-offset-4"
          onClick={() => setIsAll(true)}
        >
          Zobrazit další {hidden}
        </Button>
      ) : null}
    </>
  )
}

function QuoteList({ reports }: { reports: ReportQuote[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {reports.map((report, index) => (
        <li
          key={`${report.reporter.id}-${index}`}
          className="flex flex-col gap-0.5"
        >
          <p className="text-sm">{report.note ? `„${report.note}“` : reasonLabel(report.reason)}</p>
          <p className="text-caption text-muted-foreground">
            {report.note ? `${reasonLabel(report.reason)} · ` : null}
            {report.reporter.name} · {shortDateLabel(report.createdAt)}
          </p>
        </li>
      ))}
    </ul>
  )
}

/** The reasons counted: „Spam nebo podvod 2× · Něco jiného“. */
export const reasonsSummary = (reports: ReportQuote[]): string => {
  const counts = new Map<string, number>()
  for (const report of reports) {
    const label = reasonLabel(report.reason)
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([label, count]) => (count > 1 ? `${label} ${count}×` : label))
    .join(" · ")
}

/** The history of interventions, newest first (Figma S-02d, S-02ud). */
export function InterventionHistory({
  history,
  hasTarget,
  empty,
}: {
  history: HistoryEntry[]
  /** The user's panel: each entry says which event or group it was about. */
  hasTarget: boolean
  empty: string
}) {
  if (history.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <ul className="flex flex-col gap-3">
      {history.map((entry) => (
        <li
          key={entry.id}
          className="flex flex-col gap-0.5"
        >
          <p className="text-sm font-semibold">
            {INTERVENTION_LABELS[entry.type] ?? entry.type}
            {hasTarget && entry.targetLabel ? ` · ${entry.targetLabel}` : null}
          </p>
          <p className="text-sm">„{entry.reason}“</p>
          <p className="text-caption text-muted-foreground">
            {entry.by.name} · {historyTime.format(entry.at).replace(",", "")} ·{" "}
            {entry.revertedAt ? `vráceno ${shortDateLabel(entry.revertedAt)}` : "platí"}
          </p>
        </li>
      ))}
    </ul>
  )
}
