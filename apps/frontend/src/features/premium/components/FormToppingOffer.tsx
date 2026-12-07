import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { TrendingUp } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { BandButton } from "@/components/PageBand/BandButton"
import { PlusOffer } from "@/components/PlusOffer/PlusOffer"
import { isPremiumEnabled } from "@/config/env"

import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import {
  formatPrice,
  TOPPING_WHERE,
  toppingDaysLabel,
  toppingsLeftLabel,
} from "@/features/premium/lib/premiumCopy"

/**
 * Before „Zveřejnit akci“ (N15b, Figma D-01, D-01d › Nabídka): topping is in sight, not behind a
 * paywall — what it does and what it costs, with the prices of GET /api/premium/plans. Topping
 * itself comes after publishing, on the detail. Until the prices load, nothing; nothing at all
 * while the paid plan is off (VITE_PREMIUM_ENABLED, as everything paid). Who has Plus sees how
 * many toppings are left, not the price and the way to Plus (review #599). A members-only event
 * can't be topped: the form leaves the offer out then.
 */
export function FormToppingOffer({
  viewerId,
  isEnabled = isPremiumEnabled,
}: {
  viewerId: string
  isEnabled?: boolean
}) {
  const plans = useQuery({ ...plansQueryOptions(), enabled: isEnabled })
  const status = useQuery({ ...premiumStatusQueryOptions(viewerId), enabled: isEnabled })
  if (!isEnabled || !plans.data || !status.data) return null
  const { prices, toppingDays, plusToppingsPerMonth } = plans.data
  const what = `Po zveřejnění ji můžeš topovat: ${toppingDaysLabel(toppingDays)} bude první ${TOPPING_WHERE}.`
  if (status.data.plan === "plus") {
    return (
      <PlusOffer
        icon={TrendingUp}
        title="Chceš, aby ji vidělo víc lidí?"
      >
        {`${what} ${toppingsLeftLabel(status.data.toppings.total)}.`}
      </PlusOffer>
    )
  }
  return (
    <PlusOffer
      icon={TrendingUp}
      title="Chceš, aby ji vidělo víc lidí?"
      actions={
        <BandButton asChild>
          <Link to={ROUTES.plans}>Co umí Plus</Link>
        </BandButton>
      }
    >
      {`${what} Jedno topování ${formatPrice(prices.topping)}, s Plus máš ${plusToppingsPerMonth} každý měsíc.`}
    </PlusOffer>
  )
}
