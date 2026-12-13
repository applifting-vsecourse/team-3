import { useId } from "react"
import { useFormContext } from "react-hook-form"

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"

import { EVENT_LEVELS, WHAT_TO_BRING_MAX_LENGTH } from "@/features/events/api/eventSchemas"
import { InlineRadios } from "@/features/events/components/EventForm/InlineRadios"
import { PriceFields } from "@/features/events/components/EventForm/PriceFields"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"
import { LEVEL_LABELS } from "@/features/events/lib/practicalInfo"

const LEVEL_OPTIONS = [
  { value: "none", label: "Neuvádět" },
  ...EVENT_LEVELS.map((level) => ({ value: level, label: LEVEL_LABELS[level] })),
] as const

/** „Praktické údaje“: optional, after both columns, on a phone after the last field. */
export function PracticalInfoSection() {
  const id = useId()
  const { control } = useFormContext<EventFormValues>()
  return (
    <section
      aria-labelledby={id}
      className="order-13 flex flex-col gap-5 md:order-none md:col-span-2 md:grid md:grid-cols-2 md:gap-x-12"
    >
      <div className="flex flex-col gap-1 md:col-span-2">
        <h2
          id={id}
          className="type-card-heading"
        >
          Praktické údaje
        </h2>
        <p className="text-sm text-muted-foreground">
          Nepovinné. Pomůžou lidem rozhodnout se, jestli je akce pro ně.
        </p>
      </div>
      <div className="flex flex-col gap-5">
        <PriceFields />
        <FormField
          control={control}
          name="level"
          render={({ field }) => (
            <FormItem>
              <FormLabel id={`${id}-level-label`}>Úroveň</FormLabel>
              <FormControl>
                <InlineRadios
                  id={`${id}-level`}
                  ref={field.ref}
                  options={LEVEL_OPTIONS}
                  value={field.value}
                  onValueChange={field.onChange}
                />
              </FormControl>
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={control}
        name="whatToBring"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Co s sebou</FormLabel>
            <FormControl>
              <Input
                placeholder="např. sálová obuv, pití"
                {...field}
              />
            </FormControl>
            <FormDescription>Krátce, nejvýš {WHAT_TO_BRING_MAX_LENGTH} znaků.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </section>
  )
}
