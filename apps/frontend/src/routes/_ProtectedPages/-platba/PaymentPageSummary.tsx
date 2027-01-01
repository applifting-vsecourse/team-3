import type { Plans, Product } from "@/features/premium/api/premiumSchemas"
import { PlusPeriodToggle } from "@/features/premium/components/plus/PlusPeriodToggle"
import {
  formatPrice,
  isPlusProduct,
  plusMonthSentence,
  plusYearSavingLabel,
  PRODUCT_NAMES,
  promotionWhoSentence,
  toppingDaysLabel,
  toppingFirstSentence,
  type PlusProduct,
} from "@/features/premium/lib/premiumCopy"

export function PaymentPageSummary({
  product,
  plans,
  canCompare,
  plusValidUntil,
  onPlusProductChange,
  isPaying,
}: {
  product: Product
  plans: Plans
  canCompare: boolean
  plusValidUntil: Date | null
  onPlusProductChange?: (product: PlusProduct) => void
  isPaying: boolean
}) {
  const points = isPlusProduct(product)
    ? [
        `${plans.plusToppingsPerMonth} topování akce každý měsíc (nevyužitá se nepřevádějí)`,
        `${plans.plusPromotionsPerMonth} promování akce každý měsíc`,
        `Až ${plans.friendRequestsPerDay.plus} nových lidí denně v Najdi parťáka místo ${plans.friendRequestsPerDay.free}`,
        plusMonthSentence(plusValidUntil, product),
      ]
    : product === "promotion"
      ? [
          promotionWhoSentence(plans.promotionRadiusKm),
          `Promovaná ${toppingDaysLabel(plans.promotionDays)}, nejdéle do začátku akce`,
          "Nepropadá: použiješ ji, kdy budeš chtít",
        ]
      : [
          `${toppingFirstSentence(plans.toppingDays)}, nejdéle do začátku`,
          "Se štítkem „Topováno“ a označená na mapě",
          "Nepropadá: použiješ ho, kdy budeš chtít",
        ]
  return (
    <section
      aria-labelledby="payment-summary"
      className="flex flex-col gap-3"
    >
      <h2
        id="payment-summary"
        className="type-card-heading"
      >
        {PRODUCT_NAMES[product]}
      </h2>
      {isPlusProduct(product) && onPlusProductChange ? (
        <PlusPeriodToggle
          value={product}
          onChange={onPlusProductChange}
          saving={canCompare ? plusYearSavingLabel(plans.prices) : null}
          yearPrice={formatPrice(plans.prices.plus_year)}
          isDisabled={isPaying}
        />
      ) : null}
      <p className="type-feature">
        {formatPrice(plans.prices[product])}
        {product === "plus" ? <span className="text-body font-normal"> / měsíc</span> : null}
        {product === "plus_year" ? <span className="text-body font-normal"> / rok</span> : null}
      </p>
      <ul className="flex list-disc flex-col gap-1 pl-5 text-body">
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </section>
  )
}
