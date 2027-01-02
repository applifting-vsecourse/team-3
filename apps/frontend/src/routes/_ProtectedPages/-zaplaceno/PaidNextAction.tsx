import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { PaidAction } from "@/features/premium/lib/checkout"

/** A button of „Zaplaceno“: the cream main one, or the quiet one under it. */
export function PaidNextAction({ action, isQuiet }: { action: PaidAction; isQuiet?: boolean }) {
  const { label, target } = action
  return (
    <Button
      asChild
      size="lg"
      variant={isQuiet ? "ghost" : "default"}
      className="h-11 w-full text-body font-semibold"
    >
      {target.kind === "page" ? (
        <Link to={target.to}>{label}</Link>
      ) : (
        // `promote` and `top` open the event's dialog on its tab; the payer confirms there
        <Link
          to={ROUTES.eventDetail}
          params={{ eventId: target.eventId }}
          search={
            target.kind === "promote"
              ? { propagovat: 1 }
              : target.kind === "top"
                ? { topovat: 1 }
                : {}
          }
        >
          {label}
        </Link>
      )}
    </Button>
  )
}
