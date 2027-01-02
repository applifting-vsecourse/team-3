import { useId, type ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { useFormContext } from "react-hook-form"

import { ROUTES } from "@/app/routes"
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"

import type { EventInput } from "@/features/events/api/eventSchemas"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

import { RadioCards, type RadioCardOption } from "./RadioCards"

const VISIBILITY_OPTIONS: RadioCardOption<NonNullable<EventInput["visibility"]>>[] = [
  {
    value: "public",
    title: "Veřejná",
    hint: "Najde ji a přihlásí se kdokoli.",
  },
  {
    value: "members",
    title: "Jen pro členy skupiny",
    hint: "Uvidí ji a přihlásí se jen členové. V hledání, na mapě ani na úvodní stránce se neukáže.",
  },
]

const LOCKED_VISIBILITY_OPTIONS = VISIBILITY_OPTIONS.map((option) =>
  option.value === "members"
    ? { ...option, title: `${option.title} · Plus`, hint: `${option.hint} Jen s tarifem Plus.` }
    : option,
)

type VisibilityFieldProps = {
  /** The free members-only events are used up, a new one needs Plus: the option says so. */
  isMembersOnlyLocked: boolean
  /** How many free ones are left, seen before it is picked and while „Veřejná“ is. */
  membersOnlyNote?: string
  /** The route's Plus dialog, so the form stays filled in; without it a link where Plus helps. */
  membersOnlyPlus?: ReactNode
}

/** Who sees a new group event. */
export function VisibilityField({
  isMembersOnlyLocked,
  membersOnlyNote,
  membersOnlyPlus,
}: VisibilityFieldProps) {
  const id = useId()
  const { control } = useFormContext<EventFormValues>()
  return (
    <FormField
      control={control}
      name="visibility"
      render={({ field }) => (
        <FormItem className="order-11 md:order-none">
          <FormLabel id={`${id}-label`}>Kdo akci uvidí *</FormLabel>
          <FormControl>
            <RadioCards
              id={id}
              ref={field.ref}
              options={isMembersOnlyLocked ? LOCKED_VISIBILITY_OPTIONS : VISIBILITY_OPTIONS}
              value={field.value}
              onValueChange={field.onChange}
            />
          </FormControl>
          {membersOnlyNote ? (
            <FormDescription className="text-foreground">{membersOnlyNote}</FormDescription>
          ) : null}
          <FormMessage />
          {/* the route's dialog stays mounted while unlocked too: paying unlocks the option
              under the open dialog */}
          {membersOnlyPlus ??
            (isMembersOnlyLocked || membersOnlyNote ? (
              <Link
                to={ROUTES.plans}
                className="self-start text-sm font-medium underline underline-offset-4"
              >
                Co obsahuje Plus
              </Link>
            ) : null)}
        </FormItem>
      )}
    />
  )
}
