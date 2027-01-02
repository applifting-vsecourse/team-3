import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Skeleton } from "@/components/ui/skeleton"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"

import type { CheckoutOrigin } from "@/features/premium/api/checkoutSchemas"
import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { Product } from "@/features/premium/api/premiumSchemas"
import { PaymentForm } from "@/features/premium/components/payment/PaymentForm"
import { PaymentLoadError } from "@/features/premium/components/payment/PaymentLoadError"
import { StripeRedirect } from "@/features/premium/components/payment/StripeRedirect"
import { useCheckoutVisible } from "@/features/premium/hooks/useCheckout"
import { useOpenCheckout } from "@/features/premium/hooks/useOpenCheckout"
import { usePay } from "@/features/premium/hooks/usePremiumMutations"
import { isPlusProduct, type PlusProduct } from "@/features/premium/lib/premiumCopy"

import { PaymentPageSummary } from "./PaymentPageSummary"

type PaymentPageProps = {
  viewerId: string
  product: Product
  /** Where the payer came from: a cancelled payment returns there, a paid one leads on from it. */
  origin?: CheckoutOrigin
  /** After paying: the page refreshes what the plan changes elsewhere (Najdi parťáka's limit). */
  onPaid?: () => void
  /**
   * „Měsíčně / Ročně“ (#354): the route puts the other Plus in the address, which is another
   * payment (the page is keyed by the product). Without it the choice isn't offered.
   */
  onPlusProductChange?: (product: PlusProduct) => void
}

/**
 * /platba (#354): what is being bought and the way to pay — straight to Stripe's test page, or
 * the simulated card where Stripe isn't there. Either way it ends on „Zaplaceno“. The way from
 * /tarify and the profile: an event's dialog pays inside
 * itself (PurchaseSteps, PO 7. 12.). Two columns
 * on desktop (DESIGN.md › Layout: no big empty areas), one under the other on a phone.
 */
export function PaymentPage({
  viewerId,
  product,
  origin = "plans",
  onPaid,
  onPlusProductChange,
}: PaymentPageProps) {
  const navigate = useNavigate()
  const isOnScreen = useCheckoutVisible()
  const { returnedFrom, remember } = useOpenCheckout(viewerId, product)
  const plans = useQuery(plansQueryOptions())
  // paying early adds the month after the running one (review #567)
  const status = useQuery(premiumStatusQueryOptions(viewerId))
  const plusValidUntil = status.data?.plan === "plus" ? status.data.plusValidUntil : null
  const { pay, paymentPlans, hasNewPrice, canCompare, onSimulated, isAtStripe, isGatewayPending } =
    usePay(viewerId, product, plans.data, undefined, onPaid)

  return (
    <>
      <Seo title="Platba" />
      <PageBand
        title={
          isPlusProduct(product)
            ? "Pořídit Plus"
            : product === "promotion"
              ? "Koupit promování"
              : "Koupit topování"
        }
        back={{ to: ROUTES.plans, fallbackLabel: "Tarify", label: "Tarify" }}
        isCompactOnMobile
      />
      <div className={PAGE_WITH_NAV}>
        {/* paid with the simulated card: on the way to „Zaplaceno“ */}
        {plans.isPending || isGatewayPending || pay.isSuccess ? (
          <div
            aria-busy
            aria-label="Načítám platbu"
            className="grid gap-8 md:grid-cols-2"
          >
            <Skeleton className="h-40" />
            <Skeleton className="h-72" />
          </div>
        ) : plans.isError ? (
          <PaymentLoadError
            message={plans.error.message}
            onRetry={() => void plans.refetch()}
          />
        ) : paymentPlans ? (
          <div className="grid items-start gap-8 md:grid-cols-2 md:gap-12">
            <PaymentPageSummary
              product={product}
              plans={paymentPlans}
              canCompare={canCompare}
              plusValidUntil={plusValidUntil}
              onPlusProductChange={onPlusProductChange}
              isPaying={pay.isPending || isAtStripe}
            />
            {isAtStripe ? (
              <StripeRedirect
                product={product}
                origin={origin}
                onSimulated={onSimulated}
                returnedFrom={returnedFrom}
                onRedirect={remember}
              />
            ) : (
              <PaymentForm
                product={product}
                amount={paymentPlans.prices[product]}
                hasNewPrice={hasNewPrice}
                isPending={pay.isPending}
                onPay={async (card) => {
                  // the simulation ends where Stripe does: the server says there what was paid
                  const { payment } = await pay.mutateAsync({
                    card,
                    amount: paymentPlans.prices[product],
                  })
                  if (!isOnScreen.current) return
                  void navigate({
                    to: ROUTES.paid,
                    search: { platba: payment.id, odkud: origin },
                    replace: true,
                  })
                }}
              />
            )}
          </div>
        ) : null}
      </div>
    </>
  )
}
