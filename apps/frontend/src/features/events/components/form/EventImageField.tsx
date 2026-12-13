import { useId } from "react"
import { useFormContext } from "react-hook-form"

import { ImageField } from "@/components/ImageField/ImageField"
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"

import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

/** `onPreparingChange`: a picked photo still being made ready, saving now would leave it out. */
export function EventImageField({
  onPreparingChange,
}: {
  onPreparingChange: (isPreparing: boolean) => void
}) {
  const labelId = useId()
  const form = useFormContext<EventFormValues>()
  return (
    <FormField
      control={form.control}
      name="image"
      render={({ field }) => (
        <FormItem className="order-12 md:order-none">
          <FormLabel id={labelId}>Plakát nebo fotka</FormLabel>
          <FormControl>
            <ImageField
              ref={field.ref}
              value={field.value}
              onChange={(value) => {
                field.onChange(value)
                form.clearErrors("image")
              }}
              onRefuse={(message) => form.setError("image", { message })}
              onPreparingChange={onPreparingChange}
              addLabel="Přidat plakát nebo fotku"
              labelId={labelId}
            />
          </FormControl>
          <FormDescription>
            Nepovinné. JPEG, PNG nebo WebP, velký obrázek zmenšíme. Bez vlastního obrázku se u akce
            ukáže fotka aktivity.
          </FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
