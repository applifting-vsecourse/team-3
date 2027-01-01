import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import { PaidSurface } from "./PaidSurface"

/** Why there is nothing to celebrate; `unknown`: no such payment of this payer, or no answer. */
export type PaidProblemKind = "cancelled" | "failed" | "unpaid" | "unknown"

const COPY: Record<PaidProblemKind, { title: string; text: string }> = {
  cancelled: {
    title: "Platba se nedokončila",
    text: "Nic jsme ti nestrhli, můžeš to zkusit znovu.",
  },
  failed: {
    title: "Platbu se nepodařilo potvrdit",
    text: "Údaje o platbě nesouhlasí, proto jsme ti nic nepřipsali. Zkus to prosím znovu.",
  },
  unpaid: {
    title: "Tahle platba ještě neproběhla",
    text: "Nic jsme ti nestrhli ani nepřipsali. Můžeš ji zkusit znovu.",
  },
  unknown: {
    title: "Platbu se nepodařilo najít",
    text: "Nic jsme ti nepřipsali. Jestli jsi právě platil, zkus stránku načíst znovu.",
  },
}

type PaidProblemProps = {
  kind: PaidProblemKind
  /** The event the payment was for: trying again starts there. */
  eventId?: string | null
}

/** The payment didn't go through: what happened in one sentence and the way to try again. */
export function PaidProblem({ kind, eventId }: PaidProblemProps) {
  const { title, text } = COPY[kind]
  return (
    <PaidSurface>
      <div className="flex flex-col gap-2">
        <h1 className="type-feature">{title}</h1>
        <p className="text-on-hero-muted">{text}</p>
      </div>
      <Button
        asChild
        size="lg"
        className="h-11 w-full max-w-[360px]"
      >
        {eventId ? (
          <Link
            to={ROUTES.eventDetail}
            params={{ eventId }}
          >
            Zpět na akci
          </Link>
        ) : (
          <Link to={ROUTES.plans}>Zpět na tarify</Link>
        )}
      </Button>
    </PaidSurface>
  )
}
