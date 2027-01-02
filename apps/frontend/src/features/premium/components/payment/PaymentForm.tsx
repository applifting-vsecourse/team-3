import { useRef, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Info, Loader2 } from "lucide-react"
import { useForm } from "react-hook-form"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { useRevealFormErrors } from "@/hooks/useRevealFormErrors"
import { apiErrorCode } from "@/lib/api-client"

import type { Product } from "@/features/premium/api/premiumSchemas"
import type { CardInput } from "@/features/premium/hooks/usePremiumMutations"
import {
  cardSchema,
  TEST_CARD,
  TEST_CARD_DECLINED,
  type CardFormValues,
} from "@/features/premium/lib/card"
import { formatPrice, TEST_PAYMENT } from "@/features/premium/lib/premiumCopy"

import { PaymentCardFields } from "./PaymentCardFields"

/** Where a refusal of the API belongs: at its field, or above the form (a declined card). */
const FIELD_OF: Record<string, keyof CardFormValues> = {
  INVALID_CARD_NUMBER: "cardNumber",
  TEST_CARD_ONLY: "cardNumber",
  INVALID_EXPIRY: "expiry",
  CARD_EXPIRED: "expiry",
  INVALID_CVC: "cvc",
}

type PaymentFormProps = {
  product: Product
  amount: number
  hasNewPrice: boolean
  isPending: boolean
  /** Resolves once paid; rejects with the API's error, shown at its field or above the form. */
  onPay: (card: CardInput) => Promise<unknown>
  /** For tests. */
  now?: Date
}

/**
 * The simulated card (#354): number, expiry and CVC, and a clear „nothing is paid“ notice with
 * the test cards. Autocomplete is off: the browser should neither offer a real card nor keep
 * this one. The card's data goes to the API only to be checked; it is never stored.
 */
export function PaymentForm({
  product,
  amount,
  hasNewPrice,
  isPending,
  onPay,
  now,
}: PaymentFormProps) {
  const [failure, setFailure] = useState<{ product: Product; message: string } | null>(null)
  const serverError = failure?.product === product ? failure.message : null
  const form = useForm<CardFormValues>({
    resolver: zodResolver(cardSchema(now)),
    // useRevealFormErrors focuses instead, after scrolling its own way
    shouldFocusError: false,
    defaultValues: { cardNumber: "", expiry: "", cvc: "" },
  })
  const formRef = useRevealFormErrors(form, serverError)

  // Two submissions can finish validation before the pending state disables the button.
  const isSubmitting = useRef(false)
  const submit = async (card: CardFormValues) => {
    if (isSubmitting.current) return
    isSubmitting.current = true
    setFailure(null)
    try {
      await onPay(card)
    } catch (error) {
      isSubmitting.current = false
      const field = FIELD_OF[apiErrorCode(error) ?? ""]
      const message = error instanceof Error ? error.message : "Platba se nepovedla."
      if (field) form.setError(field, { message }, { shouldFocus: true })
      else setFailure({ product, message })
    }
  }

  return (
    <Form {...form}>
      <form
        ref={formRef}
        noValidate
        // inside a dialog of another form (the event's, #354) React bubbles the submit through
        // the portal to that form too: this one is only the card's
        onSubmit={(event) => {
          event.stopPropagation()
          void form.handleSubmit(submit)(event)
        }}
        className="flex flex-col gap-5"
        aria-label="Platba kartou"
      >
        <Alert variant="info">
          <Info aria-hidden />
          <AlertTitle>{TEST_PAYMENT}</AlertTitle>
          <AlertDescription>
            {hasNewPrice && !serverError ? (
              <p role="status">Cena se změnila. Pro tuhle platbu platí {formatPrice(amount)}.</p>
            ) : null}
            <p>
              Zadej testovací kartu <span className="font-semibold">{TEST_CARD}</span>, platnost
              třeba 12/34 a libovolné CVC. Karta {TEST_CARD_DECLINED} ukáže zamítnutou platbu. Údaje
              z karty se nikam neukládají.
            </p>
          </AlertDescription>
        </Alert>
        {serverError ? (
          <Alert variant="destructive">
            <AlertTitle>Platba neprošla</AlertTitle>
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        ) : null}
        <PaymentCardFields />
        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          className="self-start"
        >
          {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
          Zaplatit {formatPrice(amount)}
        </Button>
      </form>
    </Form>
  )
}
