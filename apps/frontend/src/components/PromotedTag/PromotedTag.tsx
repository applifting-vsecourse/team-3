import { TrendingUp } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * „Topováno“ (#69, #354): a topped event is always marked — paid placement is never hidden
 * (team 17. 11.; Eventbrite's small „Promoted“ at the top of the ad). Quiet on purpose: the
 * neutral badge's outline (`control-border`, 3:1 on the card), never lime, which is the
 * brand's „Chybí“ signal (DESIGN.md › Colour).
 */
export function PromotedTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 w-fit items-center gap-1 rounded-full border border-control-border px-2 text-xs font-semibold text-foreground",
        className,
      )}
    >
      <TrendingUp
        aria-hidden
        className="size-3.5"
      />
      Topováno
    </span>
  )
}
