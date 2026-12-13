import { useFormContext } from "react-hook-form"

import { Button } from "@/components/ui/button"
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"

import type { AddressSuggestion } from "@/features/events/api/addressSearch"
import { AddressCombobox } from "@/features/events/components/AddressCombobox"
import type { useEventLocation } from "@/features/events/hooks/useEventLocation"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

type AddressFieldProps = {
  location: ReturnType<typeof useEventLocation>
  /** Where the suggestions look first. */
  near: { lat: number; lng: number }
  onPick: (suggestion: AddressSuggestion) => void
}

/** The address, with suggestions, and the offer to take the address of a moved pin. */
export function AddressField({ location, near, onPick }: AddressFieldProps) {
  const { control } = useFormContext<EventFormValues>()
  return (
    <FormField
      control={control}
      name="address"
      render={({ field }) => (
        <FormItem className="order-3 md:order-none">
          <FormLabel>Adresa *</FormLabel>
          <FormControl>
            <AddressCombobox
              placeholder="např. Herna Karlín, Křižíkova 52, Praha 8"
              autoComplete="off"
              className="h-11"
              {...field}
              onChange={(value) => {
                location.typeAddress(value)
              }}
              near={near}
              onPick={onPick}
            />
          </FormControl>
          <FormDescription role="status">{location.notice}</FormDescription>
          {location.pendingAddress ? (
            <div
              className="flex flex-col gap-2 border-l border-border pl-3"
              role="group"
              aria-label="Změna adresy podle špendlíku"
            >
              <p className="text-sm font-medium">Použít adresu podle špendlíku?</p>
              <p className="text-sm text-muted-foreground">{location.pendingAddress}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={location.acceptAddress}
                >
                  Použít adresu
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={location.keepAddress}
                >
                  Ponechat moji
                </Button>
              </div>
            </div>
          ) : null}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
