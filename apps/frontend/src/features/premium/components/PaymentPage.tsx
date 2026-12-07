import { useEffect, useRef } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Check, RefreshCw } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import {
  plansQueryOptions,
  premiumStatusQueryOptions,
} from "@/features/premium/api/premiumQueryOptions"
import type { Plans, PremiumStatus, Product } from "@/features/premium/api/premiumSchemas"
import { usePay } from "@/features/premium/hooks/usePremiumMutations"
import {
  dialogSearchFor,
  formatPlanDay,
  formatPrice,
  isPlusProduct,
  plusMonthSentence,
  plusYearSavingLabel,
  PRODUCT_NAMES,
  promotionsLeftLabel,
  promotionWhoSentence,
  toppingDaysLabel,
  toppingFirstSentence,
  toppingsLeftLabel,
  type DialogTabSearch,
  type PlusProduct,
} from "@/features/premium/lib/premiumCopy"

import { PaymentForm } from "./PaymentForm"
import { PlusPeriodToggle } from "./PlusPeriodToggle"

type PaymentPageProps = {
  viewerId: string
  product: Product
  /** From the event's dialog (#69, #104): after paying, back to this event with the dialog open. */
  eventId?: string
  /** The dialog's tab the payment started from (#104); back to it. */
  returnTab?: DialogTabSearch
  /** After paying: the page refreshes what the plan changes elsewhere (Najdi parťáka's limit). */
  onPaid?: () => void
  /**
   * „Měsíčně / Ročně“ (#354): the route puts the other Plus in the address, which is another
   * payment (the page is keyed by the product). Without it the choice isn't offered.
   */
  onPlusProductChange?: (product: PlusProduct) => void
}

/**
 * /platba (#354): what is being bought, the simulated card and, once paid, the confirmation and
 * the one next step — back to the event to finish its topping, or to the profile. Two columns
 * on desktop (DESIGN.md › Layout: no big empty areas), one under the other on a phone.
 */
export function PaymentPage({
  viewerId,
  product,
  eventId,
  returnTab,
  onPaid,
  onPlusProductChange,
}: PaymentPageProps) {
  const plans = useQuery(plansQueryOptions())
  // paying early adds the month after the running one (review #567)
  const status = useQuery(premiumStatusQueryOptions(viewerId))
  const plusValidUntil = status.data?.plan === "plus" ? status.data.plusValidUntil : null
  const pay = usePay(viewerId, product, eventId, onPaid)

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
        description="Simulovaná platba kartou, nic se neplatí."
        back={
          eventId
            ? {
                to: ROUTES.eventDetail,
                params: { eventId },
                search: dialogSearchFor(product, returnTab),
                fallbackLabel: "Zpět k akci",
              }
            : { to: ROUTES.plans, fallbackLabel: "Tarify", label: "Tarify" }
        }
        isCompactOnMobile
      />
      <div className={cn(PAGE, "pb-24")}>
        {plans.isPending ? (
          <div
            aria-busy
            aria-label="Načítám platbu"
            className="grid gap-8 md:grid-cols-2"
          >
            <Skeleton className="h-40" />
            <Skeleton className="h-72" />
          </div>
        ) : plans.isError ? (
          <Alert variant="destructive">
            <AlertTitle>Platbu se nepodařilo načíst</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{plans.error.message}</span>
              <Button
                variant="outline"
                size="lg"
                onClick={() => void plans.refetch()}
              >
                <RefreshCw aria-hidden />
                Zkusit znovu
              </Button>
            </AlertDescription>
          </Alert>
        ) : pay.isSuccess ? (
          <Paid
            product={product}
            premium={pay.data.premium}
            eventId={eventId}
            returnTab={returnTab}
          />
        ) : (
          <div className="grid items-start gap-8 md:grid-cols-2 md:gap-12">
            <Summary
              product={product}
              plans={plans.data}
              plusValidUntil={plusValidUntil}
              onPlusProductChange={onPlusProductChange}
              isPaying={pay.isPending}
            />
            <PaymentForm
              amount={plans.data.prices[product]}
              isPending={pay.isPending}
              onPay={(card) => pay.mutateAsync(card)}
            />
          </div>
        )}
      </div>
    </>
  )
}

function Summary({
  product,
  plans,
  plusValidUntil,
  onPlusProductChange,
  isPaying,
}: {
  product: Product
  plans: Plans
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
          saving={plusYearSavingLabel(plans.prices)}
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

/**
 * Paid: a calm confirmation (the check only scales in under `motion-safe:`), focused so a
 * screen reader hears it, and one next step.
 */
function Paid({
  product,
  premium,
  eventId,
  returnTab,
}: {
  product: Product
  premium: PremiumStatus
  eventId?: string
  returnTab?: DialogTabSearch
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const text =
    isPlusProduct(product) && premium.plusValidUntil
      ? `Plus máš do ${formatPlanDay(premium.plusValidUntil)}. ${toppingsLeftLabel(premium.toppings.total)}. ${promotionsLeftLabel(premium.promotions.total)}.`
      : product === "promotion"
        ? `${promotionsLeftLabel(premium.promotions.total)}.`
        : `${toppingsLeftLabel(premium.toppings.total)}.`
  return (
    <section
      aria-labelledby="paid-heading"
      className="flex flex-col items-start gap-4"
    >
      <span
        aria-hidden
        className="flex size-14 items-center justify-center rounded-full border border-tile-border bg-secondary text-secondary-foreground motion-safe:duration-500 motion-safe:animate-in motion-safe:zoom-in-50"
      >
        <Check className="size-7" />
      </span>
      <h2
        id="paid-heading"
        ref={heading}
        tabIndex={-1}
        className="type-feature outline-none"
      >
        Zaplaceno
      </h2>
      <p className="text-body">{text}</p>
      <p className="text-sm text-muted-foreground">
        Platba byla jen simulovaná, nic se nezaplatilo. Potvrzení ti pošleme e-mailem.
      </p>
      {eventId ? (
        <Button
          asChild
          size="lg"
        >
          <Link
            to={ROUTES.eventDetail}
            params={{ eventId }}
            search={dialogSearchFor(product, returnTab)}
          >
            {dialogSearchFor(product, returnTab).propagovat
              ? "Dokončit promování"
              : "Dokončit topování"}
          </Link>
        </Button>
      ) : (
        <Button
          asChild
          size="lg"
        >
          <Link to={ROUTES.profile}>Zpět na profil</Link>
        </Button>
      )}
    </section>
  )
}
