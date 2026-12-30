import type { Control } from "react-hook-form"

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { NAME_MAX_LENGTH } from "@/lib/validation/name"

import type { ProfileInput } from "@/features/profile/api/profileSchemas"

export function ProfileNameFields({ control }: { control: Control<ProfileInput> }) {
  return (
    <>
      <FormField
        control={control}
        name="firstName"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Jméno</FormLabel>
            <FormControl>
              <Input
                autoComplete="given-name"
                maxLength={NAME_MAX_LENGTH}
                className="h-11"
                {...field}
                value={field.value ?? ""}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="lastName"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Příjmení</FormLabel>
            <FormControl>
              <Input
                autoComplete="family-name"
                maxLength={NAME_MAX_LENGTH}
                className="h-11"
                {...field}
                value={field.value ?? ""}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  )
}
