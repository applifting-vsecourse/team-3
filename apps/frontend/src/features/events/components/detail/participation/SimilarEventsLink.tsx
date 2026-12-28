import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { similarEventsSearch } from "@/features/events/lib/similarEvents"

/**
 * „Podobné akce v okolí“ (Figma A-05 · Stavy, UX audit U2): /akce with the same activity in
 * the same locality, so a full event or a rejected request isn't a dead end.
 */
export function SimilarEventsLink({
  event,
  variant = "ghost",
}: {
  event: EventDetail
  variant?: "ghost" | "outline"
}) {
  return (
    <Button
      asChild
      variant={variant}
      size="lg"
      className={variant === "ghost" ? "self-start" : undefined}
    >
      <Link
        to={ROUTES.events}
        search={similarEventsSearch(event)}
      >
        Podobné akce v okolí
      </Link>
    </Button>
  )
}
