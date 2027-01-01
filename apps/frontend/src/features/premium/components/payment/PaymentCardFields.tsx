import { useFormContext } from "react-hook-form"

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"

import {
  formatCardNumber,
  formatExpiry,
  TEST_CARD,
  type CardFormValues,
} from "@/features/premium/lib/card"

/** Switching the Plus period keeps the test card, even when the payment's price changes. */
export function PaymentCardFields() {
  const { control } = useFormContext<CardFormValues>()
  return (
    <>
      <FormField
        control={control}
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
          control={control}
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
          control={control}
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
    </>
  )
}
