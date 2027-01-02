import type { ReactNode } from "react"
import type { Control } from "react-hook-form"

import { ActivityCombobox } from "@/components/CatalogCombobox/ActivityCombobox"
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import type { Activity, ActivityCategory } from "@/lib/catalog/catalogSchemas"

import type { ProfileInput } from "@/features/profile/api/profileSchemas"

import { InterestsCard } from "./InterestsCard"
import { PickedInterests } from "./PickedInterests"

/** What „Upravit“ on the Zájmy card gets: the catalog, what is picked and how to change it. */
export type InterestChoice = {
  categories: ActivityCategory[]
  picked: { id: string; name: string }[]
  /** As many as the API takes. */
  limit: number
  /** While the profile saves. */
  isDisabled: boolean
  onToggle: (activity: Activity) => void
  onRemove: (id: string) => void
}

/** As many as the API takes (profileInputSchema). */
const MAX_INTERESTS = 50

type InterestsFieldProps = {
  control: Control<ProfileInput>
  categories: ActivityCategory[]
  nameOf: (id: string) => string | undefined
  /** /profil/upravit: „Upravit“ with a dialog on a card, in place of the search. */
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
      render={({ field }) => {
        const picked = field.value.map((id) => ({ id, name: nameOf(id) ?? "Aktivita" }))
        const isFull = field.value.length >= MAX_INTERESTS
        const remove = (id: string) =>
          field.onChange(field.value.filter((current) => current !== id))
        const add = (id: string) => {
          if (!isFull && !field.value.includes(id)) field.onChange([...field.value, id])
        }
        if (interestChoice) {
          return (
            <FormItem>
              <InterestsCard
                picked={picked}
                edit={interestChoice({
                  categories,
                  picked,
                  limit: MAX_INTERESTS,
                  isDisabled,
                  onToggle: ({ id }) => (field.value.includes(id) ? remove(id) : add(id)),
                  onRemove: remove,
                })}
              />
              <FormMessage />
            </FormItem>
          )
        }
        return (
          <FormItem>
            <FormLabel>Zájmy</FormLabel>
            <FormControl>
              <ActivityCombobox
                categories={categories}
                value=""
                disabled={isDisabled || isFull}
                onChange={add}
              />
            </FormControl>
            {picked.length ? (
              <PickedInterests
                interests={picked}
                onRemove={remove}
              />
            ) : (
              <p className="text-sm text-muted-foreground">Vyber aktivity, které tě zajímají.</p>
            )}
            {/* a pick over the limit does nothing, so say why */}
            {isFull ? (
              <p
                role="status"
                className="text-sm text-muted-foreground"
              >
                Víc než {MAX_INTERESTS} zájmů vybrat nejde. Některý odeber a pak přidej jiný.
              </p>
            ) : null}
            <FormMessage />
          </FormItem>
        )
      }}
    />
  )
}
