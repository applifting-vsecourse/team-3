import { useFormContext } from "react-hook-form"

import { ActivityCombobox } from "@/components/CatalogCombobox/ActivityCombobox"
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import type { Catalog } from "@/lib/catalog/catalogSearch"

import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

type EventActivityFieldProps = {
  categories: Catalog["categories"]
  /** Why the activity can't change, if it can't: an edit, or a group's own activity. */
  lockedBecause?: "edit" | "group"
}

export function EventActivityField({ categories, lockedBecause }: EventActivityFieldProps) {
  const { control } = useFormContext<EventFormValues>()
  return (
    <FormField
      control={control}
      name="activityId"
      render={({ field }) => (
        <FormItem className="order-2 md:order-none">
          <FormLabel>Aktivita *</FormLabel>
          <FormControl>
            <ActivityCombobox
              categories={categories}
              ref={field.ref}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              disabled={lockedBecause !== undefined}
            />
          </FormControl>
          {lockedBecause ? (
            <p className="text-sm text-muted-foreground">
              {lockedBecause === "edit"
                ? "Aktivitu po založení změnit nejde."
                : "Aktivita je podle skupiny a změnit nejde."}
            </p>
          ) : null}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
