import { type ReactNode } from "react"

import type { QueueTarget } from "@/features/admin/api/reportQueueApi"
import { countLabel, dateLabel } from "@/features/admin/lib/directory"
import { earlierLabel, reasonLabel, reportDateLabel } from "@/features/admin/lib/reportQueue"

import { ReportedRatingText } from "./ReportedRating"
import { ReportTargetContext } from "./ReportTargetContext"
import { ReportTargetLinks } from "./ReportTargetLinks"

/** Expanded (Figma S-01d): „Co lidé napsali“ beside „Souvislosti“ and the decision. */
export function ReportTargetDetail({
  id,
  target,
  decisions,
}: {
  id: string
  target: QueueTarget
  decisions: ReactNode
}) {
  return (
    <div
      id={id}
      className="grid gap-6 pt-1 pb-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10 lg:pl-10"
    >
      <section className="flex flex-col gap-3">
        <h3 className="text-caption font-semibold text-muted-foreground">Co lidé napsali</h3>
        {target.targetType === "rating" || target.targetType === "participant_rating" ? (
          <ReportedRatingText
            rating={target.rating}
            reported={target.reports[0]?.reported ?? null}
          />
        ) : null}
        <ul className="flex flex-col gap-4">
          {target.reports.map((report) => (
            <li
              key={report.id}
              className="flex flex-col gap-0.5 border-l-2 border-border pl-4"
            >
              <p className="font-semibold">{reasonLabel(report.reason)}</p>
              {report.note ? (
                <p className="break-words whitespace-pre-line">„{report.note}“</p>
              ) : (
                <p className="text-muted-foreground">Bez komentáře</p>
              )}
              <p className="text-caption text-muted-foreground">
                {report.reporter.name} · {reportDateLabel(report.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="text-caption font-semibold text-muted-foreground">Souvislosti</h3>
        <ReportTargetContext target={target} />
        {/* closed, the latest intervention may be the decision itself (review #698): it says
            what was decided and why instead */}
        {target.closed ? null : <p>{earlierLabel(target)}</p>}
        <ReportTargetLinks target={target} />
        {target.closed ? (
          <div className="flex flex-col gap-0.5">
            {target.closed.note ? (
              <p className="break-words whitespace-pre-line">„{target.closed.note}“</p>
            ) : null}
            <p className="text-muted-foreground">
              Rozhodnuto {dateLabel(target.closed.at)}
              {target.closed.by ? ` · ${target.closed.by.name}` : null}
            </p>
          </div>
        ) : decisions ? (
          <div className="flex flex-col gap-3 pt-2">
            <p className="text-caption font-semibold text-muted-foreground">
              Rozhodnutí vyřídí{" "}
              {target.count === 1
                ? "nahlášení"
                : `všechna ${countLabel(target.count, ["nahlášení", "nahlášení", "nahlášení"])}`}
            </p>
            {decisions}
          </div>
        ) : null}
      </section>
    </div>
  )
}
