import { BackLink } from "@/components/BackLink/BackLink"
import { SubBar } from "@/components/PageBand/SubBar"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { EVENTS_BACK } from "@/features/events/lib/eventDetailNav"

import { EventDetailError } from "./EventDetailError"
import { EventDetailSkeleton } from "./EventDetailSkeleton"
import { EventNotFound } from "./EventNotFound"

/**
 * Loading, an error or „not found“: the page's column with the way back, before there is a band.
 * On a phone the way back is the bar the detail will have (PO 26. 11., #447): the header doesn't
 * show first and then give way to it (the Header steps aside for a SubBar), nor when it fails
 * (review #448).
 */
export function EventDetailStatePage({
  isDesktop,
  isNotFound,
  isError,
  onRetry,
}: {
  isDesktop: boolean
  isNotFound?: boolean
  isError: boolean
  onRetry?: () => void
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
        {isNotFound ? (
          <EventNotFound />
        ) : isError ? (
          <EventDetailError onRetry={onRetry} />
        ) : (
          <EventDetailSkeleton isDesktop={isDesktop} />
        )}
      </div>
    </>
  )
}
