import type { Control } from "react-hook-form"

import { LocalityCombobox } from "@/components/CatalogCombobox/LocalityCombobox"
import { Button } from "@/components/ui/button"
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import type { Locality } from "@/lib/catalog/catalogSchemas"

import type { ProfileInput } from "@/features/profile/api/profileSchemas"

type HomeLocalityFieldProps = {
  control: Control<ProfileInput>
  localities: Locality[]
  isDisabled: boolean
  /** The wizard requires a home, so there it can't be cleared. */
  canClear: boolean
}

export function HomeLocalityField({
  control,
  localities,
  isDisabled,
  canClear,
}: HomeLocalityFieldProps) {
  return (
    <FormField
      control={control}
      name="homeLocalityId"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Domovská lokalita</FormLabel>
          <FormControl>
            <LocalityCombobox
              localities={localities}
              value={field.value ?? ""}
              disabled={isDisabled}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
            />
          </FormControl>
          {field.value && canClear ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="justify-self-start"
              onClick={() => field.onChange(null)}
            >
              Vymazat lokalitu
            </Button>
          ) : null}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
