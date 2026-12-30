import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

/** The organizer's way to rate the participants, from the detail (D-05, PO 26. 11.). */
export function RateParticipantsLink({ eventId }: { eventId: string }) {
  return (
    <Button
      asChild
      size="lg"
    >
      <Link
        to={ROUTES.rateParticipants}
        params={{ eventId }}
      >
        Ohodnotit účastníky
      </Link>
    </Button>
  )
}
