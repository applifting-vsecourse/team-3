import { useId } from "react"
import { useFormContext } from "react-hook-form"

import { LocationPicker } from "@/components/map/LocationPicker"
import type { LatLng } from "@/components/map/mapGeometry"
import { Button } from "@/components/ui/button"
import { FormField, FormItem, FormMessage } from "@/components/ui/form"
import type { Catalog } from "@/lib/catalog/catalogSearch"

import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

type PlaceFieldProps = {
  center: LatLng
  /** The locality to offer moving a far pin to (`suggestedCenterOf`), or null. */
  suggestedCenter: Catalog["localities"][number] | null
  /** `isCenter`: the pin went on the cross in the middle, not where the map was tapped. */
  onPick: (point: LatLng, isCenter?: boolean) => void
}

/** The meeting point on the map. */
export function PlaceField({ center, suggestedCenter, onPick }: PlaceFieldProps) {
  const labelId = useId()
  const errorId = useId()
  const { control } = useFormContext<EventFormValues>()
  return (
    <FormField
      control={control}
      name="place"
      render={({ field, fieldState }) => (
        <FormItem className="order-4 md:order-none">
          {/* the map isn't a form control, so a heading names it, not a <label> */}
          <p
            id={labelId}
            className="text-sm leading-none font-medium"
          >
            Místo na mapě *
          </p>
          <p className="text-sm text-muted-foreground">
            Klepni do mapy tam, kde se sejdete. Nebo mapu posuň a umísti špendlík na křížek
            uprostřed.
          </p>
          <LocationPicker
            value={field.value}
            onChange={(point, source) => onPick(point, source === "center")}
            center={center}
            labelledBy={labelId}
            isInvalid={Boolean(fieldState.error)}
            describedBy={fieldState.error ? errorId : undefined}
            // the map has the room of its own column on desktop
            mapClassName="md:h-100"
          />
          {suggestedCenter ? (
            <div className="flex flex-wrap items-center gap-2">
              <p
                className="text-sm text-muted-foreground"
                role="status"
              >
                Špendlík je dál od středu lokality {suggestedCenter.name}.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onPick(suggestedCenter)}
              >
                Přesunout do středu lokality
              </Button>
            </div>
          ) : null}
          <FormMessage id={errorId} />
        </FormItem>
      )}
    />
  )
}
