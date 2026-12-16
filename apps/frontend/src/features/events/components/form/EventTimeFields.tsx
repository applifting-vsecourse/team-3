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

import { normalizeClockTime } from "@/features/events/lib/clockTime"
import { nextDayEndHint } from "@/features/events/lib/endHint"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

/** A typed time, not a time picker: „9:00“ or „0900“ both work. */
const CLOCK_INPUT = {
  type: "text",
  inputMode: "numeric",
  autoComplete: "off",
  spellCheck: false,
  className: "h-11",
} as const

/** The start and the optional end; an end before the start is the next day. */
export function EventTimeFields() {
  const form = useFormContext<EventFormValues>()
  const [day, start, end] = useWatch({ control: form.control, name: ["day", "start", "end"] })
  const endHint = nextDayEndHint(day, start, end)

  const finishTime = (name: "start" | "end") => {
    const raw = form.getValues(name)
    const normalized = normalizeClockTime(raw)
    if (normalized !== null || !raw.trim()) {
      form.setValue(name, normalized ?? "", { shouldDirty: true })
    }
    // A changed start can resolve the equality error of an already touched end.
    const endState = form.getFieldState("end")
    void form.trigger(
      name === "start" && (endState.isTouched || endState.invalid) ? ["start", "end"] : name,
    )
  }

  return (
    <div className="order-7 grid grid-cols-2 items-start gap-3 md:order-none">
      <FormField
        control={form.control}
        name="start"
        render={({ field }) => {
          const normalized = normalizeClockTime(field.value)
          return (
            <FormItem>
              <FormLabel>Začátek *</FormLabel>
              <FormControl>
                <Input
                  {...CLOCK_INPUT}
                  placeholder="např. 9:00"
                  {...field}
                  onBlur={() => {
                    field.onBlur()
                    finishTime("start")
                  }}
                />
              </FormControl>
              <FormDescription>
                Čas napiš jako 9:00 nebo 0900.
                <span
                  role="status"
                  className="block"
                >
                  {normalized && normalized < "05:00"
                    ? "Začátek je mezi půlnocí a pátou ráno. Zkontroluj, jestli je čas správný."
                    : ""}
                </span>
              </FormDescription>
              <FormMessage />
            </FormItem>
          )
        }}
      />
      <FormField
        control={form.control}
        name="end"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Konec</FormLabel>
            <FormControl>
              <Input
                {...CLOCK_INPUT}
                placeholder="např. 18:30"
                {...field}
                onBlur={() => {
                  field.onBlur()
                  finishTime("end")
                }}
              />
            </FormControl>
            <FormDescription>{endHint ?? "Nepovinné"}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  )
}
