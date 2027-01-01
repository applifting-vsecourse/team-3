import { Check, Crown } from "lucide-react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { initials } from "@/lib/initials"

type PaidBadgeProps = {
  /** Plus: a big lime crown over the payer's avatar in a lime ring. Otherwise only the tick. */
  plusOf?: string
}

/** What stands over the title: who has Plus now, or that one purchase is paid. */
export function PaidBadge({ plusOf }: PaidBadgeProps) {
  if (plusOf === undefined) {
    return (
      <span
        aria-hidden
        data-slot="paid-tick"
        className="mt-6 flex size-20 items-center justify-center rounded-full border-[3px] border-primary text-primary xs:mt-[3.125rem] xs:size-30 md:mt-[3.875rem] md:size-34"
      >
        <Check className="size-10 xs:size-14" />
      </span>
    )
  }
  return (
    <span
      aria-hidden
      data-slot="paid-avatar"
      className="relative flex flex-col items-center pt-6 xs:mt-2 xs:pt-[2.625rem] md:mt-3 md:pt-[3.125rem]"
    >
      <Crown
        data-slot="paid-crown"
        className="absolute top-0 z-10 size-9 fill-primary text-primary motion-safe:animate-paid-crown xs:size-16 md:size-18"
      />
      <span className="relative flex size-20 items-center justify-center xs:size-30 md:size-34">
        <svg
          className="absolute inset-0 size-full -rotate-90 text-primary"
          viewBox="0 0 120 120"
          fill="none"
        >
          <circle
            data-slot="paid-ring"
            cx="60"
            cy="60"
            r="58.5"
            pathLength="1"
            stroke="currentColor"
            strokeWidth="3"
            strokeDasharray="1"
            className="motion-safe:animate-paid-ring"
          />
        </svg>
        <Avatar className="size-16 xs:size-26 md:size-30">
          <AvatarFallback className="border border-tile-border bg-secondary text-2xl font-semibold text-secondary-foreground xs:text-4xl">
            {initials(plusOf)}
          </AvatarFallback>
        </Avatar>
      </span>
    </span>
  )
}
