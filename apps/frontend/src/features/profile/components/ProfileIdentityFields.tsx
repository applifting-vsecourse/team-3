import type { Control } from "react-hook-form"

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { BIO_MAX_LENGTH } from "@/lib/validation/limits"
import { NICKNAME_DESCRIPTION, NICKNAME_MAX_LENGTH } from "@/lib/validation/name"

import type { ProfileInput } from "@/features/profile/api/profileSchemas"

import { ProfileNameFields } from "./ProfileNameFields"

type ProfileIdentityFieldsProps = {
  control: Control<ProfileInput>
  /** The wizard offers the nickname alone, without the first name and surname. */
  hasFullName: boolean
}

/** Who I am: the name, the nickname and the bio. */
export function ProfileIdentityFields({ control, hasFullName }: ProfileIdentityFieldsProps) {
  return (
    <>
      {hasFullName ? <ProfileNameFields control={control} /> : null}
      <FormField
        control={control}
        name="nickname"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Přezdívka</FormLabel>
            <FormControl>
              <Input
                autoComplete="nickname"
                maxLength={NICKNAME_MAX_LENGTH}
                className="h-11"
                {...field}
              />
            </FormControl>
            <FormDescription>{NICKNAME_DESCRIPTION}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="bio"
        render={({ field }) => (
          <FormItem>
            <FormLabel>O mně</FormLabel>
            <FormDescription>Pár vět pro partu, nejvýš {BIO_MAX_LENGTH} znaků.</FormDescription>
            <FormControl>
              <Textarea
                {...field}
                placeholder="Třeba co tě baví a na jakou akci chceš vyrazit."
                value={field.value ?? ""}
                maxLength={BIO_MAX_LENGTH}
                rows={4}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  )
}
