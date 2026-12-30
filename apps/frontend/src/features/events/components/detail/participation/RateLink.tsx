import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

/**
 * The past event's one primary action for who was there: the rating page (C-03, #66). Once
 * rated, the same page to change it, as a secondary button that says the stars given — the
 * primary „Ohodnotit akci“ read as if the rating hadn't been saved (#528).
 */
export function RateLink({ eventId, stars }: { eventId: string; stars: number | null }) {
  return (
    <Button
      asChild
      variant={stars === null ? "default" : "outline"}
      size="lg"
    >
      <Link
        to={ROUTES.rateEvent}
        params={{ eventId }}
      >
        {stars === null ? (
          "Ohodnotit akci"
        ) : (
          // the star is read „4 z 5 hvězd“, not „černá hvězda 4“ (QA-A142, as StarsShown)
          <>
            Tvoje hodnocení <span aria-hidden>★ {stars}</span>
            <span className="sr-only">{stars} z 5 hvězd</span> · Upravit
          </>
        )}
      </Link>
    </Button>
  )
}
