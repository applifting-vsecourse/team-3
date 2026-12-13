import { useState } from "react"
import { useFormContext, useWatch } from "react-hook-form"

import type { Catalog } from "@/lib/catalog/catalogSearch"

import { AddressField } from "@/features/events/components/EventForm/AddressField"
import { FormColumn } from "@/features/events/components/EventForm/FormColumn"
import { LocalityField } from "@/features/events/components/EventForm/LocalityField"
import { PlaceField } from "@/features/events/components/EventForm/PlaceField"
import { useEventLocation } from "@/features/events/hooks/useEventLocation"
import { mapCenterOf, suggestedCenterOf } from "@/features/events/lib/eventFormPlace"
import type { EventFormValues } from "@/features/events/lib/eventFormSchema"

type WhereColumnProps = {
  localities: Catalog["localities"]
  /** The address the form starts with, for the lookup to know it was typed by hand. */
  initialAddress: string
  /** Where the map starts before a locality is picked, e.g. a guess from the IP. */
  initialMapCenter?: { lat: number; lng: number }
}

/** „Kde“: the address, the pin on the map and the locality, each filling in the others. */
export function WhereColumn({ localities, initialAddress, initialMapCenter }: WhereColumnProps) {
  const form = useFormContext<EventFormValues>()
  const [localityId, place] = useWatch({ control: form.control, name: ["localityId", "place"] })
  const [didChangeLocality, setDidChangeLocality] = useState(false)
  const [isPickingLocality, setIsPickingLocality] = useState(false)
  const selectedLocality = localities.find((l) => l.id === localityId)
  const mapCenter = mapCenterOf(localities, selectedLocality, initialMapCenter)

  const setOptions = () => ({ shouldDirty: true, shouldValidate: form.formState.isSubmitted })
  const location = useEventLocation({
    localities,
    initialAddress,
    getValues: () => form.getValues(),
    setAddress: (value) => form.setValue("address", value, setOptions()),
    setPlace: (value) => form.setValue("place", value, setOptions()),
    setLocality: (value) => form.setValue("localityId", value, setOptions()),
  })

  return (
    <FormColumn heading="Kde">
      <AddressField
        location={location}
        near={place ?? mapCenter}
        onPick={(suggestion) => {
          setDidChangeLocality(false)
          location.pickAddress(suggestion)
        }}
      />
      <PlaceField
        center={mapCenter}
        suggestedCenter={suggestedCenterOf(didChangeLocality, place, selectedLocality)}
        onPick={(point, isCenter) => {
          setDidChangeLocality(false)
          void location.pickPoint(point, isCenter)
        }}
      />
      <LocalityField
        localities={localities}
        selected={selectedLocality}
        hasPlace={Boolean(place)}
        isPicking={isPickingLocality}
        onStartPicking={() => setIsPickingLocality(true)}
        onPick={() => {
          location.cancelLookup()
          setDidChangeLocality(true)
        }}
      />
    </FormColumn>
  )
}
