import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { CheckoutOrigin } from "@/features/premium/api/checkoutSchemas"

type StripeReturnedProps = {
  paymentId: string
  origin: CheckoutOrigin
  onContinue: () => void
}

/**
 * Back from Stripe with the browser's own button. That says nothing about the payment: it may
 * be paid in another window or before going back. So nothing is claimed and nothing starts by
 * itself; the payer goes on in the same payment or has it checked.
 */
export function StripeReturned({ paymentId, origin, onContinue }: StripeReturnedProps) {
  return (
    <div className="flex flex-col gap-4">
      <div
        role="status"
        className="flex flex-col gap-2"
      >
        <p className="font-medium">Platba už je založená</p>
        <p className="text-sm text-muted-foreground">
          Zatím nevíme, jestli proběhla. Můžeš v ní pokračovat, nebo ji nechat zkontrolovat.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Button
          size="lg"
          className="h-11"
          onClick={onContinue}
        >
          Pokračovat v platbě
        </Button>
        <Button
          asChild
          variant="outline"
          size="lg"
          className="h-11"
        >
          <Link
            to={ROUTES.paid}
            search={{ platba: paymentId, odkud: origin }}
          >
            Zkontrolovat platbu
          </Link>
        </Button>
      </div>
    </div>
  )
}
