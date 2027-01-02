import type { Plans, Product } from "@/features/premium/api/premiumSchemas"
import { PlusPeriodToggle } from "@/features/premium/components/plus/PlusPeriodToggle"
import {
  formatPrice,
  isPlusProduct,
  plusMonthSentence,
  plusYearSavingLabel,
  PRODUCT_NAMES,
  promotionWhoSentence,
  toppingFirstSentence,
  type PlusProduct,
} from "@/features/premium/lib/premiumCopy"

export function PaymentStepSummary({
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
  /** While paying the period stays as it is: the payment is for the one picked (review #727, as #669 on /platba). */
  isPaying: boolean
}) {
  const sentence = isPlusProduct(product)
    ? plusMonthSentence(plusValidUntil, product)
    : product === "promotion"
      ? promotionWhoSentence(plans.promotionRadiusKm)
      : toppingFirstSentence(plans.toppingDays)
  return (
    <div className="flex flex-col gap-2">
      {isPlusProduct(product) && onPlusProductChange ? (
        <PlusPeriodToggle
          value={product}
          onChange={onPlusProductChange}
          saving={canCompare ? plusYearSavingLabel(plans.prices) : null}
          yearPrice={formatPrice(plans.prices.plus_year)}
          isDisabled={isPaying}
        />
      ) : null}
      <p className="type-card-heading">{PRODUCT_NAMES[product]}</p>
      <p className="type-feature">
        {formatPrice(plans.prices[product])}
        {product === "plus" ? <span className="text-body font-normal"> / měsíc</span> : null}
        {product === "plus_year" ? <span className="text-body font-normal"> / rok</span> : null}
      </p>
      <p className="text-body">{sentence}.</p>
    </div>
  )
}
