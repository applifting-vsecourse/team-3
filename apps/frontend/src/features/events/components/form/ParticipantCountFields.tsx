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

import type { EventFormValues } from "@/features/events/lib/eventFormSchema"
import { participantCountNote } from "@/features/events/lib/eventFormValues"
import { offAppPlacesLeftHint } from "@/features/events/lib/offAppCount"

/**
 * Text, not number: „10-12“ or „15+“ stays what was typed and gets „Zadej celé číslo“, never
 * silently „bez omezení“ or 0 (GOV.UK).
 */
const COUNT_INPUT = { type: "text", inputMode: "numeric", className: "h-11" } as const

type ParticipantCountFieldsProps = {
  isEdit: boolean
  /** The approved when editing: the maximum can't go below them. */
  approvedCount: number
  /** The saved number of people off the app, when editing. */
  initialOffAppCount: number
}

/** The minimum, the optional maximum and the people going outside the app. */
export function ParticipantCountFields({
  isEdit,
  approvedCount,
  initialOffAppCount,
}: ParticipantCountFieldsProps) {
  const labelId = useId()
  const { control } = useFormContext<EventFormValues>()
  const [max, offApp] = useWatch({ control, name: ["maxParticipants", "offAppCount"] })
  // what's left for sign-ups in the app once the people off the app are in
  const placesLeft = offAppPlacesLeftHint(max, offApp, approvedCount)
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="order-8 flex flex-col gap-2 md:order-none"
    >
      <p
        id={labelId}
        className="text-sm leading-none font-medium"
      >
        Počet účastníků *
      </p>
      <div className="grid grid-cols-2 items-start gap-3">
        <FormField
          control={control}
          name="minParticipants"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Minimum</FormLabel>
              <FormControl>
                <Input
                  {...COUNT_INPUT}
                  placeholder="např. 4"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={control}
          name="maxParticipants"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Maximum</FormLabel>
              <FormControl>
                <Input
                  {...COUNT_INPUT}
                  placeholder="bez omezení"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <FormField
        control={control}
        name="offAppCount"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Lidé mimo aplikaci</FormLabel>
            {/* the same grid as the two fields above, so it is as wide as one of them */}
            <div className="grid grid-cols-2 gap-3">
              <FormControl>
                <Input
                  {...COUNT_INPUT}
                  placeholder="0"
                  {...field}
                />
              </FormControl>
            </div>
            <FormDescription>
              Kdo jde a nepřihlásí se tu, třeba po domluvě přímo s tebou. Počítají se do minima i
              maxima, jména ani hodnocení nemají.
              {placesLeft ? ` ${placesLeft}` : null}
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <p className="text-sm text-muted-foreground">
        {participantCountNote(isEdit, approvedCount, offApp, initialOffAppCount)}
      </p>
    </div>
  )
}
