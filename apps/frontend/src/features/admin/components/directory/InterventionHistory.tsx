import { PRAGUE_TZ } from "@/lib/time"

import type { HistoryEntry } from "@/features/admin/api/directoryApi"
import { INTERVENTION_LABELS, shortDateLabel } from "@/features/admin/lib/directory"

const historyTime = new Intl.DateTimeFormat("cs-CZ", {
  timeZone: PRAGUE_TZ,
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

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
          {/* a dismissal's reason is optional (#71) */}
          {entry.reason ? <p className="text-sm">„{entry.reason}“</p> : null}
          <p className="text-caption text-muted-foreground">
            {entry.by.name} · {historyTime.format(entry.at).replace(",", "")} ·{" "}
            {entry.revertedAt ? `vráceno ${shortDateLabel(entry.revertedAt)}` : "platí"}
          </p>
        </li>
      ))}
    </ul>
  )
}
