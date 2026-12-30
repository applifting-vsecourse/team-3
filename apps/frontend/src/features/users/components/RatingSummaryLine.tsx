import { formatAverage } from "@/lib/ratingSummary"

import type { PublicSummary } from "@/features/users/api/publicProfile"

export function RatingSummaryLine({ value }: { value: PublicSummary }) {
  return (
    <p>
      {value.count > 0 && value.average !== null ? (
        // DESIGN.md › Copy: an average always shows its count
        <>
          <strong>★ {formatAverage(value.average)}</strong>{" "}
          <span className="text-muted-foreground">({value.count} hodnocení)</span>
        </>
      ) : (
        <span className="text-muted-foreground">zatím bez hodnocení</span>
      )}
    </p>
  )
}
