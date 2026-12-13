import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { Info, Loader2 } from "lucide-react"
import { useForm } from "react-hook-form"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { useRevealFormErrors } from "@/hooks/useRevealFormErrors"
import { apiErrorCode } from "@/lib/api-client"

import type { CardInput } from "@/features/premium/hooks/usePremiumMutations"
import {
  cardSchema,
  formatCardNumber,
  formatExpiry,
  TEST_CARD,
  TEST_CARD_DECLINED,
  type CardFormValues,
} from "@/features/premium/lib/card"
import { formatPrice } from "@/features/premium/lib/premiumCopy"

/** Where a refusal of the API belongs: at its field, or above the form (a declined card). */
const FIELD_OF: Record<string, keyof CardFormValues> = {
  INVALID_CARD_NUMBER: "cardNumber",
  TEST_CARD_ONLY: "cardNumber",
  INVALID_EXPIRY: "expiry",
  CARD_EXPIRED: "expiry",
  INVALID_CVC: "cvc",
}

type PaymentFormProps = {
  amount: number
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
export function PaymentForm({ amount, isPending, onPay, now }: PaymentFormProps) {
  const [serverError, setServerError] = useState<string | null>(null)
  const form = useForm<CardFormValues>({
    resolver: zodResolver(cardSchema(now)),
    // useRevealFormErrors focuses instead, after scrolling its own way
    shouldFocusError: false,
    defaultValues: { cardNumber: "", expiry: "", cvc: "" },
  })
  const formRef = useRevealFormErrors(form, serverError)

  const submit = async (card: CardFormValues) => {
    setServerError(null)
    try {
      await onPay(card)
    } catch (error) {
      const field = FIELD_OF[apiErrorCode(error) ?? ""]
      const message = error instanceof Error ? error.message : "Platba se nepovedla."
      if (field) form.setError(field, { message }, { shouldFocus: true })
      else setServerError(message)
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
          <AlertTitle>Toto je simulovaná platba, nic se neplatí.</AlertTitle>
          <AlertDescription>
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
        <FormField
          control={form.control}
          name="cardNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Číslo karty *</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  onChange={(event) => field.onChange(formatCardNumber(event.target.value))}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={TEST_CARD}
                  className="h-11"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="expiry"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Platnost *</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    onChange={(event) => field.onChange(formatExpiry(event.target.value))}
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="MM/RR"
                    className="h-11"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="cvc"
            render={({ field }) => (
              <FormItem>
                <FormLabel>CVC *</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    onChange={(event) =>
                      field.onChange(event.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="123"
                    className="h-11"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          className="self-start"
        >
          {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
          {isPending ? "Platím…" : `Zaplatit ${formatPrice(amount)}`}
        </Button>
      </form>
    </Form>
  )
}
