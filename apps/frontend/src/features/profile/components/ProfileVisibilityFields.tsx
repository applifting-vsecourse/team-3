import { useId } from "react"
import type { Control } from "react-hook-form"

import { FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import {
  PROFILE_VISIBILITIES,
  type ProfileInput,
  type ProfileVisibility,
} from "@/features/profile/api/profileSchemas"
import { DEFAULT_VISIBILITY } from "@/features/profile/lib/profileSave"

/** The circles are nested, the widest first. */
const VISIBILITY_LABEL: Record<ProfileVisibility, string> = {
  everyone: "Všichni",
  friends: "Přátelé a organizátoři",
  organizers: "Jen organizátoři",
  nobody: "Jen já",
}
const VISIBILITY_FIELDS = [
  { name: "photoVisibility", label: "Fotka" },
  { name: "bioVisibility", label: "O mně" },
  { name: "pastEventsVisibility", label: "Navštívené akce" },
] as const

type ProfileVisibilityFieldsProps = {
  control: Control<ProfileInput>
  isDisabled: boolean
}

/** „Kdo co uvidí“: who sees the photo, the bio and the visited events. */
export function ProfileVisibilityFields({ control, isDisabled }: ProfileVisibilityFieldsProps) {
  const hintId = useId()
  return (
    <fieldset
      aria-describedby={hintId}
      className="min-w-0 space-y-3"
    >
      <legend className="text-sm font-semibold">Kdo co uvidí</legend>
      <p
        id={hintId}
        className="text-xs text-muted-foreground"
      >
        Organizátoři jsou ti, na jejichž akce se hlásíš. Přezdívku a zájmy vidí všichni.
      </p>
      {VISIBILITY_FIELDS.map(({ name, label }) => (
        <FormField
          key={name}
          control={control}
          name={name}
          render={({ field }) => (
            <FormItem className="grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-3">
              <FormLabel className="font-normal">{label}</FormLabel>
              <Select
                value={field.value ?? DEFAULT_VISIBILITY[name]}
                disabled={isDisabled}
                onValueChange={field.onChange}
              >
                <FormControl>
                  <SelectTrigger
                    ref={field.ref}
                    onBlur={field.onBlur}
                    className="h-11 w-full rounded-lg"
                  >
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent className="rounded-lg border-card-border">
                  {PROFILE_VISIBILITIES.map((visibility) => (
                    <SelectItem
                      key={visibility}
                      value={visibility}
                    >
                      {VISIBILITY_LABEL[visibility]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormItem>
          )}
        />
      ))}
    </fieldset>
  )
}
