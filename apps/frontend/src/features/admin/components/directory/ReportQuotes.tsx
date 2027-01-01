import { useState } from "react"

import { Button } from "@/components/ui/button"

import type { ReportQuote } from "@/features/admin/api/directoryApi"

import { QuoteList } from "./QuoteList"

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
