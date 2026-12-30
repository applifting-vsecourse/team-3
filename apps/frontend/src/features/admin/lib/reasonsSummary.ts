import type { ReportQuote } from "@/features/admin/api/directoryApi"

import { reasonLabel } from "./reportQueue"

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
