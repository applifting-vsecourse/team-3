import { Link } from "@tanstack/react-router"
import { CirclePlus, Lock, Sparkles, TrendingUp, UserPlus, type LucideIcon } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

import type { Plans } from "@/features/premium/api/premiumSchemas"
import {
  formatPrice,
  plusDialogPoints,
  plusMonthSentence,
  plusYearSavingLabel,
  TEST_PAYMENT,
  type PlusPoint,
  type PlusProduct,
} from "@/features/premium/lib/premiumCopy"

import { PlusBuyButton } from "./PlusBuyButton"
import { PlusPeriodToggle } from "./PlusPeriodToggle"

// each line's icon by what it is about (Figma T-04)
const POINT_ICONS: Record<PlusPoint["id"], LucideIcon> = {
  toppings: TrendingUp,
  promotions: Sparkles,
  membersOnly: Lock,
  partners: UserPlus,
  extras: CirclePlus,
}

type PlusOfferStepProps = {
  plans: Plans
  /** The first sentence, by where the dialog was opened (plusIntroSentence). */
  intro: string
  product: PlusProduct
  onProductChange: (product: PlusProduct) => void
  /** Plus running: „Pořídit Plus“ prolongs it, the note says from when. */
  plusValidUntil: Date | null
  onBuy: () => void
  /** „Všechny tarify“ in a new tab, so a form under the dialog keeps what is typed (review #727). */
  isPlansInNewTab?: boolean
  /**
   * An unsaved form lies under the dialog: paying leaves the page (Stripe, then „Zaplaceno“),
   * so it happens in a new tab and what is typed stays. Only there; elsewhere no new windows.
   */
  isPayInNewTab?: boolean
}

/**
 * The dialog's first step (Figma T-04, PO 7. 12.): „HobbyHub Plus“ as the title, the sentence
 * for what was just tried, „Měsíčně / Ročně“ and Plus as one dark card with the brand's lime
 * button — the on-hero utility switches the tokens, as on the band. „Všechny tarify“ leads to
 * /tarify for the whole comparison.
 */
export function PlusOfferStep({
  plans,
  intro,
  product,
  onProductChange,
  plusValidUntil,
  onBuy,
  isPlansInNewTab = false,
  isPayInNewTab = false,
}: PlusOfferStepProps) {
  const buyLabel = plusValidUntil ? "Prodloužit Plus" : "Pořídit Plus"
  return (
    <>
      <DialogHeader>
        <DialogTitle>HobbyHub Plus</DialogTitle>
        <DialogDescription>{intro}</DialogDescription>
      </DialogHeader>
      <PlusPeriodToggle
        value={product}
        onChange={onProductChange}
        saving={plusYearSavingLabel(plans.prices)}
        yearPrice={formatPrice(plans.prices.plus_year)}
      />
      <section
        aria-label="Tarif Plus"
        className="flex flex-col gap-5 rounded-xl on-hero p-6"
      >
        <div className="flex flex-col items-start gap-1">
          {/* the lime label above the name (Figma T-04d, review #727) */}
          <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
            Pro organizátory
          </span>
          <p className="type-card-heading">Plus</p>
          <p className="type-feature">
            {formatPrice(plans.prices[product])}
            <span className="text-body font-normal text-on-hero-muted">
              {" "}
              {product === "plus_year" ? "ročně" : "měsíčně"}
            </span>
          </p>
        </div>
        <ul className="flex flex-col gap-3 text-body">
          {plusDialogPoints(plans).map(({ id, text }) => {
            const Icon = POINT_ICONS[id]
            return (
              <li
                key={id}
                className="flex gap-2.5"
              >
                <Icon
                  aria-hidden
                  className="mt-0.5 size-5 shrink-0"
                />
                {text}
              </li>
            )
          })}
        </ul>
        <PlusBuyButton
          product={product}
          isPayInNewTab={isPayInNewTab}
          buyLabel={buyLabel}
          onBuy={onBuy}
        />
        <p className="text-sm text-on-hero-muted">
          {plusMonthSentence(plusValidUntil, product)}.{" "}
          {isPayInNewTab
            ? "Platba se otevře v novém panelu, rozepsaná akce tady zůstane."
            : TEST_PAYMENT}
        </p>
      </section>
      <Link
        to={ROUTES.plans}
        target={isPlansInNewTab ? "_blank" : undefined}
        className="self-start text-sm font-medium underline underline-offset-4"
      >
        Všechny tarify
        {isPlansInNewTab ? <span className="sr-only"> (otevře se v novém panelu)</span> : null}
      </Link>
    </>
  )
}
