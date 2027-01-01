import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"

export type RequestDecision = {
  /** Which of the two is on its way, if any. */
  pending: "accept" | "reject" | null
  accept: () => void
  reject: () => void
}

// aria-disabled, not disabled: a disabled button would drop the focus while the answer is sent
const BUTTON = "min-h-11 flex-1 aria-disabled:opacity-50 lg:flex-none"

/** „Odmítnout“ and „Přijmout“; while one is on its way neither does anything. */
export function RequestButtons({ decision }: { decision: RequestDecision }) {
  const isPending = decision.pending !== null
  return (
    <div className="flex gap-2">
      <Button
        variant="outline"
        className={BUTTON}
        aria-disabled={isPending || undefined}
        onClick={isPending ? undefined : decision.reject}
      >
        {decision.pending === "reject" ? <Loader2 className="animate-spin" /> : null}
        Odmítnout
      </Button>
      <Button
        className={BUTTON}
        aria-disabled={isPending || undefined}
        onClick={isPending ? undefined : decision.accept}
      >
        {decision.pending === "accept" ? <Loader2 className="animate-spin" /> : null}
        Přijmout
      </Button>
    </div>
  )
}
