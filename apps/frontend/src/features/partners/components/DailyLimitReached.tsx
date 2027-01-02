import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { isPremiumEnabled as isPremiumOn } from "@/config/env"

import {
  DAILY_LIMIT_REACHED,
  freeLimitReached,
  isPlusOffered,
  PLUS_LIMIT_HINT,
} from "@/features/partners/lib/partnerDeck"

/**
 * Today's „Přidat“ is used up (#473, research › Limit): one quiet sentence under the buttons,
 * which „Přidat“ points at through `aria-describedby`. The card, „Teď ne“ and „Vrátit“ stay.
 * Only with the paid plan on a second sentence and a link (never primary: lime stays „Přidat“);
 * no countdown, no blinking, no dialog opening by itself. Who already has Plus gets no upsell.
 * The route gives the HobbyHub Plus dialog's trigger in its place (`upsell`, PO 7. 12.), so the
 * deck stays on screen; without it the link to /tarify.
 */
export function DailyLimitReached({
  id,
  plan,
  perDay,
  isPremiumEnabled = isPremiumOn,
  upsell,
}: {
  /** What „Přidat“ names in its `aria-describedby`. */
  id: string
  /** The plan the limit comes from (`limit.plan`); only „free“ hears about Plus. */
  plan: "free" | "plus"
  /** Today's limit (`limit.perDay`): on Free with the paid plan on, the free adds (#354). */
  perDay?: number
  isPremiumEnabled?: boolean
  /** In place of the link: the HobbyHub Plus dialog, opened by a link-looking button. */
  upsell?: ReactNode
}) {
  const shouldUpsell = isPlusOffered(plan, isPremiumEnabled)
  return (
    <div className="flex flex-col items-start">
      <p
        id={id}
        className="text-sm text-muted-foreground"
      >
        {shouldUpsell
          ? `${perDay === undefined ? DAILY_LIMIT_REACHED : freeLimitReached(perDay)} ${PLUS_LIMIT_HINT}`
          : DAILY_LIMIT_REACHED}
      </p>
      {shouldUpsell && upsell ? (
        upsell
      ) : shouldUpsell ? (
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
