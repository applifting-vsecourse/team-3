import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Sparkles } from "lucide-react"

import { PlusOffer } from "@/components/PlusOffer/PlusOffer"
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
 * The offer to promote an event short of people, on its detail: how many are missing, what
 * promoting does and what it costs, or how many promotions are left. „Promovat akci“ is there
 * whatever loads: the dialog asks for the state itself.
 */
export function PromotionOffer({
  viewerId,
  missingToMin,
  activityName,
  action,
}: PromotionOfferProps) {
  const plans = useQuery(plansQueryOptions())
  const status = useQuery(premiumStatusQueryOptions(viewerId))
  // both first: a price must not turn into „Zbývá ti 1.“ under the reader's eyes
  const isReady = plans.data !== undefined && !status.isPending
  return (
    <PlusOffer
      icon={Sparkles}
      title={`Chybí ${peopleLabel(missingToMin)} do minima`}
      actions={action}
    >
      {isReady
        ? promotionOfferSentence({
            price: plans.data.prices.promotion,
            radiusKm: plans.data.promotionRadiusKm,
            activityName,
            left: status.data?.promotions.total,
          })
        : null}
    </PlusOffer>
  )
}
