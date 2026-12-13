import { useFormContext } from "react-hook-form"

import { Checkbox } from "@/components/ui/checkbox"
import { FormControl, FormDescription, FormField, FormItem, FormLabel } from "@/components/ui/form"

import { RequestEmailsOffNote } from "@/features/events/components/EventForm/RequestEmailsOffNote"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

/**
 * An e-mail for each sign-up of an open event. After the cards, not between them: a checkbox
 * inside the radiogroup would break its arrow keys and its ARIA children.
 */
export function EmailOnJoinField({ hasRequestEmailsOff }: { hasRequestEmailsOff: boolean }) {
  const { control } = useFormContext<EventFormValues>()
  return (
    <FormField
      control={control}
      name="emailOnJoin"
      render={({ field }) => (
        <FormItem className="grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 pt-1 pl-4">
          <FormControl>
            <Checkbox
              ref={field.ref}
              name={field.name}
              checked={field.value}
              // the settings turned the e-mails off: the form doesn't promise ones that won't come
              disabled={hasRequestEmailsOff}
              onCheckedChange={(checked) => field.onChange(checked === true)}
              onBlur={field.onBlur}
            />
          </FormControl>
          <FormLabel className="block leading-normal">
            Posílat mi e-mail ke každé přihlášce
          </FormLabel>
          <FormDescription className="col-start-2">
            {hasRequestEmailsOff ? (
              <RequestEmailsOffNote />
            ) : (
              "Upozornění v aplikaci dostaneš vždy."
            )}
          </FormDescription>
        </FormItem>
      )}
    />
  )
}
