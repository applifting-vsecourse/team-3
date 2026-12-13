import { useId } from "react"
import { useFormContext, useWatch } from "react-hook-form"

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"

import { InlineRadios } from "@/features/events/components/EventForm/InlineRadios"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

const PRICE_OPTIONS = [
  { value: "none", label: "Neuvádět" },
  { value: "free", label: "Zdarma" },
  { value: "paid", label: "Za poplatek" },
] as const

/** The price: not given, free, or an amount per person. */
export function PriceFields() {
  const id = useId()
  const form = useFormContext<EventFormValues>()
  const priceKind = useWatch({ control: form.control, name: "priceKind" })
  return (
    <>
      <FormField
        control={form.control}
        name="priceKind"
        render={({ field }) => (
          <FormItem>
            <FormLabel id={`${id}-label`}>Cena</FormLabel>
            <FormControl>
              <InlineRadios
                id={id}
                ref={field.ref}
                options={PRICE_OPTIONS}
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value)
                  if (value !== "paid") form.clearErrors("price")
                }}
              />
            </FormControl>
          </FormItem>
        )}
      />
      {priceKind === "paid" ? (
        <FormField
          control={form.control}
          name="price"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Kč na osobu *</FormLabel>
              <FormControl>
                <Input
                  inputMode="numeric"
                  placeholder="např. 120"
                  className="max-w-40"
                  {...field}
                />
              </FormControl>
              <FormDescription>Jen informace pro lidi, platí se mimo aplikaci.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}
    </>
  )
}
