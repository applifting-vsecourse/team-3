import type { ComponentProps } from "react"

import { SearchField } from "@/components/SearchField/SearchField"

/**
 * „Hledat akci nebo aktivitu“ (#57, Figma A-02d, A-02): the title, or a keyword of the
 * activity, without diacritics. Not the main control: right in the desktop filter bar, behind
 * the magnifier in the phone's header. It writes `?q=` once typing stops (Enter at once).
 */
export function EventSearch(props: Omit<ComponentProps<typeof SearchField>, "label">) {
  return (
    <SearchField
      label="Hledat akci nebo aktivitu"
      {...props}
    />
  )
}
