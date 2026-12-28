import type { ReportQuote } from "@/features/admin/api/directoryApi"
import { shortDateLabel } from "@/features/admin/lib/directory"
import { reasonLabel } from "@/features/admin/lib/reportQueue"

export function QuoteList({ reports }: { reports: ReportQuote[] }) {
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
