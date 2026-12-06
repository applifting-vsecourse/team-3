import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { TrendingUp } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { BandButton } from "@/components/PageBand/BandButton"
import { PlusOffer } from "@/components/PlusOffer/PlusOffer"
import { isPremiumEnabled } from "@/config/env"

import { plansQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import { formatPrice, TOPPING_WHERE, toppingDaysLabel } from "@/features/premium/lib/premiumCopy"

/**
 * Before „Zveřejnit akci“ (N15b, Figma D-01, D-01d › Nabídka): topping is in sight, not behind a
 * paywall — what it does and what it costs, with the prices of GET /api/premium/plans. Topping
 * itself comes after publishing, on the detail. Until the prices load, nothing; nothing at all
 * while the paid plan is off (VITE_PREMIUM_ENABLED, as everything paid).
 */
export function FormToppingOffer({ isEnabled = isPremiumEnabled }: { isEnabled?: boolean }) {
  const plans = useQuery({ ...plansQueryOptions(), enabled: isEnabled })
  if (!isEnabled || !plans.data) return null
  const { prices, toppingDays, plusToppingsPerMonth } = plans.data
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
      {`Po zveřejnění ji můžeš topovat: ${toppingDaysLabel(toppingDays)} bude první ${TOPPING_WHERE}. Jedno topování ${formatPrice(prices.topping)}, s Plus máš ${plusToppingsPerMonth} každý měsíc.`}
    </PlusOffer>
  )
}
