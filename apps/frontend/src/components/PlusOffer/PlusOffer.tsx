import { useId, type ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * An offer of what Plus or a topping adds, where it helps right then (N15b, N26 „Výrazná“,
 * Figma Nabídka): a dark `hero` card — its icon, a short title, one sentence with the price —
 * then the lime primary and a quiet second action on the band's tokens (`on-hero`). Never a
 * paywall: what the user was doing goes on without it.
 */
export function PlusOffer({
  icon: Icon,
  title,
  children,
  actions,
  className,
}: {
  icon: LucideIcon
  title: string
  children: ReactNode
  actions?: ReactNode
  className?: string
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      data-slot="plus-offer"
      className={cn("flex gap-3 rounded-2xl on-hero bg-hero p-4 text-on-hero", className)}
    >
      <Icon
        aria-hidden
        className="mt-0.5 size-5 shrink-0"
      />
      <div className="flex min-w-0 flex-col gap-1">
        <h2
          id={titleId}
          className="text-base font-semibold"
        >
          {title}
        </h2>
        <p className="text-sm text-on-hero-muted">{children}</p>
        {actions ? (
          // Plus just bought leaves only a hidden note that holds the focus: out of the flow the
          // row takes no room, while `hidden` would drop the focus
          <div className="flex flex-wrap items-center gap-2 pt-3 empty:hidden has-[>.sr-only:only-child]:absolute">
            {actions}
          </div>
        ) : null}
      </div>
    </section>
  )
}
