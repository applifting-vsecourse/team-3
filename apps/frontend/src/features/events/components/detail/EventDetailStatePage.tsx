import type { ReactNode } from "react"

import { BackLink } from "@/components/BackLink/BackLink"
import { SubBar } from "@/components/PageBand/SubBar"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { EVENTS_BACK } from "@/features/events/lib/eventDetailNav"

/**
 * Loading, an error or „not found“: the page's column with the way back, before there is a band.
 * On a phone the way back is the bar the detail will have (PO 26. 11., #447): the header doesn't
 * show first and then give way to it (the Header steps aside for a SubBar), nor when it fails
 * (review #448).
 */
export function EventDetailStatePage({
  isDesktop,
  children,
}: {
  isDesktop: boolean
  children: ReactNode
}) {
  return (
    <>
      {isDesktop ? null : (
        <SubBar
          back={EVENTS_BACK}
          label="Detail akce"
        />
      )}
      <div className={cn(PAGE, "gap-4")}>
        {isDesktop ? <BackLink {...EVENTS_BACK} /> : null}
        {children}
      </div>
    </>
  )
}
