import { useId } from "react"
import { useFormContext } from "react-hook-form"

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"

import type { EventInput } from "@/features/events/api/eventSchemas"
import { EmailOnJoinField } from "@/features/events/components/EventForm/EmailOnJoinField"
import { RadioCards, type RadioCardOption } from "@/features/events/components/EventForm/RadioCards"
import { RequestEmailsOffNote } from "@/features/events/components/EventForm/RequestEmailsOffNote"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

const APPROVAL_OPTIONS: RadioCardOption<EventInput["approvalMode"]>[] = [
  {
    value: "open",
    title: "Bez schválení",
    hint: "Kdo se přihlásí, je rovnou na akci. Výchozí volba.",
  },
  {
    value: "approval",
    title: "Schvaluji přihlášky",
    hint: "Každou žádost schválíš nebo zamítneš v detailu akce.",
  },
]

type ApprovalModeFieldProps = {
  /** The way of joining stays as it was when editing. */
  isEdit: boolean
  /** Only the organizer gets the e-mails: another admin's edit says so instead of the choice. */
  canSetEmailOnJoin: boolean
  hasRequestEmailsOff: boolean
}

export function ApprovalModeField({
  isEdit,
  canSetEmailOnJoin,
  hasRequestEmailsOff,
}: ApprovalModeFieldProps) {
  const id = useId()
  const { control } = useFormContext<EventFormValues>()
  return (
    <FormField
      control={control}
      name="approvalMode"
      render={({ field }) => (
        <FormItem className="order-10 md:order-none">
          <FormLabel id={`${id}-label`}>Způsob přihlašování *</FormLabel>
          <FormControl>
            <RadioCards
              id={id}
              ref={field.ref}
              options={APPROVAL_OPTIONS}
              value={field.value}
              onValueChange={field.onChange}
              isDisabled={isEdit}
            />
          </FormControl>
          {!canSetEmailOnJoin ? (
            <p className="text-sm text-muted-foreground">
              E-maily o přihláškách a žádostech dostává jen organizátor akce.
            </p>
          ) : field.value === "open" ? (
            <EmailOnJoinField hasRequestEmailsOff={hasRequestEmailsOff} />
          ) : (
            // a request waits for the organizer, so it is e-mailed always
            // (NotificationService: request-received), and there is no choice to offer
            <p className="text-sm text-muted-foreground">
              {hasRequestEmailsOff ? (
                <>
                  Každá žádost ti přijde do upozornění. <RequestEmailsOffNote />
                </>
              ) : (
                "Každá žádost ti přijde do upozornění i e-mailem – čeká na tvé rozhodnutí, proto to vypnout nejde."
              )}
            </p>
          )}
          {isEdit ? (
            <p className="text-sm text-muted-foreground">
              Způsob přihlašování po založení změnit nejde.
            </p>
          ) : null}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
