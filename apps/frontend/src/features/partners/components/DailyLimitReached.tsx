import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { isPremiumEnabled as isPremiumOn } from "@/config/env"

import { DAILY_LIMIT_REACHED, PLUS_LIMIT_HINT } from "@/features/partners/lib/partnerDeck"

/**
 * Today's „Přidat“ is used up (#473, research › Limit): one quiet sentence under the buttons,
 * which „Přidat“ points at through `aria-describedby`. The card, „Teď ne“ and „Vrátit“ stay.
 * Only with the paid plan on a second sentence and a link (never primary: lime stays „Přidat“);
 * no countdown, no blinking, no dialog opening by itself. Who already has Plus gets no upsell.
 */
export function DailyLimitReached({
  id,
  plan,
  isPremiumEnabled = isPremiumOn,
}: {
  /** What „Přidat“ names in its `aria-describedby`. */
  id: string
  /** The plan the limit comes from (`limit.plan`); only „free“ hears about Plus. */
  plan: "free" | "plus"
  isPremiumEnabled?: boolean
}) {
  const shouldUpsell = isPremiumEnabled && plan === "free"
  return (
    <div className="flex flex-col items-start">
      <p
        id={id}
        className="text-sm text-muted-foreground"
      >
        {shouldUpsell ? `${DAILY_LIMIT_REACHED} ${PLUS_LIMIT_HINT}` : DAILY_LIMIT_REACHED}
      </p>
      {shouldUpsell ? (
        <Button
          asChild
          variant="link"
          className="min-h-10 px-0"
        >
          <Link to={ROUTES.plans}>Zobrazit tarify</Link>
        </Button>
      ) : null}
    </div>
  )
}
