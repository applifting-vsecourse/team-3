import type { ReactNode } from "react"
import type { Control } from "react-hook-form"

import { ActivityCombobox } from "@/components/CatalogCombobox/ActivityCombobox"
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import type { Activity, ActivityCategory } from "@/lib/catalog/catalogSchemas"

import type { ProfileInput } from "@/features/profile/api/profileSchemas"

import { PickedInterests } from "./PickedInterests"

/** What the interest picker gets: the catalog, what is picked and how to (un)pick one. */
export type InterestChoice = {
  categories: ActivityCategory[]
  selected: string[]
  /** While the profile saves. */
  isDisabled: boolean
  onToggle: (activity: Activity) => void
}

/** As many as the API takes (profileInputSchema). */
const MAX_INTERESTS = 50

type InterestsFieldProps = {
  control: Control<ProfileInput>
  categories: ActivityCategory[]
  nameOf: (id: string) => string | undefined
  /** A picker by category in place of the search. */
  interestChoice?: (choice: InterestChoice) => ReactNode
  isDisabled: boolean
}

export function InterestsField({
  control,
  categories,
  nameOf,
  interestChoice,
  isDisabled,
}: InterestsFieldProps) {
  return (
    <FormField
      control={control}
      name="interestIds"
      render={({ field }) => (
        <FormItem>
          {interestChoice ? (
            // the picker is no single control, so a heading names it, not a <label>
            <p className="text-sm leading-none font-medium">Zájmy</p>
          ) : (
            <>
              <FormLabel>Zájmy</FormLabel>
              <FormControl>
                <ActivityCombobox
                  categories={categories}
                  value=""
                  disabled={isDisabled || field.value.length >= MAX_INTERESTS}
                  onChange={(id) => {
                    if (!field.value.includes(id)) field.onChange([...field.value, id])
                  }}
                />
              </FormControl>
            </>
          )}
          {field.value.length ? (
            <PickedInterests
              interests={field.value.map((id) => ({ id, name: nameOf(id) ?? "Aktivita" }))}
              onRemove={(id) => field.onChange(field.value.filter((current) => current !== id))}
            />
          ) : (
            <p className="text-sm text-muted-foreground">Vyber aktivity, které tě zajímají.</p>
          )}
          {/* a pick over the limit does nothing, so say why — here by the picked ones, not under
                    a picker several screens long (review #419) */}
          {field.value.length >= MAX_INTERESTS ? (
            <p
              role="status"
              className="text-sm text-muted-foreground"
            >
              Víc než {MAX_INTERESTS} zájmů vybrat nejde. Některý odeber a pak přidej jiný.
            </p>
          ) : null}
          {/* PO 26. 11.: the same choice by category and activity as in the onboarding;
                    locked while saving, so no pick is lost when the saved profile comes back */}
          {interestChoice?.({
            categories,
            selected: field.value,
            isDisabled,
            onToggle: (activity) =>
              field.onChange(
                field.value.includes(activity.id)
                  ? field.value.filter((current) => current !== activity.id)
                  : field.value.length < MAX_INTERESTS
                    ? [...field.value, activity.id]
                    : field.value,
              ),
          })}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
