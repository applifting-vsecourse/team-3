import { useId, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Sparkles } from "lucide-react"

import { peopleLabel } from "@/lib/occupancy"

import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import { promotionOfferSentence } from "@/features/premium/lib/premiumCopy"

type PromotionOfferProps = {
  viewerId: string
  missingToMin: number
  activityName: string
  /** „Promovat akci“, which opens the dialog. */
  action: ReactNode
}

/**
 * The offer to promote an event short of people, on its detail, on the paid surface: how many
 * are missing, what promoting does and what it costs, or how many promotions are left.
 * „Promovat akci“ is there whatever loads: the dialog asks for the state itself.
 */
export function PromotionOffer({
  viewerId,
  missingToMin,
  activityName,
  action,
}: PromotionOfferProps) {
  const titleId = useId()
  const plans = useQuery(plansQueryOptions())
  const status = useQuery(premiumStatusQueryOptions(viewerId))
  // both first: a price must not turn into „Zbývá ti 1.“ under the reader's eyes
  const isReady = plans.data !== undefined && !status.isPending
  return (
    <section
      aria-labelledby={titleId}
      data-slot="promotion-offer"
      className="flex flex-col gap-4 rounded-2xl border border-plus-line on-plus p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-caption font-semibold">
          <Sparkles
            aria-hidden
            className="size-4.5 shrink-0"
          />
          Promování
        </p>
        {/* two of the logo's circles beside the label: a faint dot and the lime ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 44 20"
          className="pointer-events-none h-5 w-11 shrink-0"
        >
          <circle
            cx="10"
            cy="10"
            r="10"
            className="fill-on-hero opacity-12"
          />
          <circle
            cx="34"
            cy="10"
            r="8.5"
            strokeWidth="3"
            className="fill-none stroke-primary"
          />
        </svg>
      </div>
      <div className="flex flex-col gap-1.5">
        <h2
          id={titleId}
          className="type-feature"
        >
          {`Chybí ti ${peopleLabel(missingToMin)} do minima`}
        </h2>
        <p className="text-sm text-on-hero-muted">
          {isReady
            ? promotionOfferSentence({
                price: plans.data.prices.promotion,
                radiusKm: plans.data.promotionRadiusKm,
                activityName,
                left: status.isSuccess ? status.data.promotions.total : undefined,
              })
            : null}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">{action}</div>
    </section>
  )
}
