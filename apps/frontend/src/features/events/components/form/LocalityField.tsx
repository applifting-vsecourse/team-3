import { useFormContext } from "react-hook-form"

import { LocalityCombobox } from "@/components/CatalogCombobox/LocalityCombobox"
import { Button } from "@/components/ui/button"
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import type { Catalog } from "@/lib/catalog/catalogSearch"

import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

type Locality = Catalog["localities"][number]

type LocalityFieldProps = {
  localities: Locality[]
  selected: Locality | undefined
  hasPlace: boolean
  isPicking: boolean
  onStartPicking: () => void
  /** Picked by hand: the address lookup stops filling it in. */
  onPick: () => void
}

/**
 * The locality follows from the address and the pin, so it is entered once. Picking it by hand
 * is the way out when it can't be found: the field shows only then, or after „Změnit“ /
 * „Vybrat ručně“.
 */
export function LocalityField(props: LocalityFieldProps) {
  const { control } = useFormContext<EventFormValues>()
  const { selected, isPicking } = props
  return (
    <FormField
      control={control}
      name="localityId"
      render={({ field }) =>
        selected && !isPicking ? (
          <FormItem className="order-5 md:order-none">
            <p className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className="text-muted-foreground">Lokalita pro vyhledávání:</span>
              <span className="font-semibold">{selected.name}</span>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-10 px-1"
                aria-label={`Změnit lokalitu ${selected.name}`}
                onClick={props.onStartPicking}
              >
                Změnit
              </Button>
            </p>
            <FormDescription>
              Doplní se, když vybereš adresu z návrhů nebo místo na mapě.
            </FormDescription>
          </FormItem>
        ) : !props.hasPlace && !isPicking ? (
          // no address or pin yet: one line, not a second field to fill in before the address
          <FormItem className="order-5 md:order-none">
            <p className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className="text-muted-foreground">
                Lokalita pro vyhledávání se doplní podle adresy.
              </span>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-10 px-1"
                onClick={props.onStartPicking}
              >
                Vybrat ručně
              </Button>
            </p>
            <FormMessage />
          </FormItem>
        ) : (
          <FormItem className="order-5 md:order-none">
            <FormLabel>Lokalita *</FormLabel>
            <FormControl>
              <LocalityCombobox
                localities={props.localities}
                ref={field.ref}
                value={field.value}
                onChange={(value) => {
                  props.onPick()
                  field.onChange(value)
                }}
                onBlur={field.onBlur}
              />
            </FormControl>
            <FormDescription>
              Obec nebo městská část, podle které se dá akce najít. Doplní se sama podle adresy,
              tady ji můžeš změnit.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )
      }
    />
  )
}
