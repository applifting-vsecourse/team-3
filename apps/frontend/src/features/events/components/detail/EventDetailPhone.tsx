import { SubBar } from "@/components/PageBand/SubBar"
import { cn } from "@/lib/utils"

import { SaveEventToggle } from "@/features/events/components/card/SaveEventToggle"
import { EVENTS_BACK } from "@/features/events/lib/eventDetailNav"

import type { EventDetailLayoutProps } from "./eventDetailLayout"
import { ShareEventButton } from "./ShareEventButton"

/** One column, the photo above the band and the action in a bar above the bottom navigation. */
export function EventDetailPhone({
  event,
  parts,
  save,
  isShareInAction,
  isShareNudged,
  isManagementFirst,
}: EventDetailLayoutProps) {
  return (
    <>
      {/* Figma Header/Sub: back, what the page is and „Sdílet“; the photo comes before the band */}
      <SubBar
        back={EVENTS_BACK}
        label="Detail akce"
        action={
          <>
            {save ? (
              <SaveEventToggle
                {...save}
                placement="bar"
              />
            ) : null}
            {isShareInAction || isShareNudged ? null : (
              <ShareEventButton
                event={event}
                label="Sdílet"
                isInBar
              />
            )}
          </>
        }
      />
      {parts.photo}
      {parts.band}
      <article className="flex flex-col gap-5 px-4 pt-5">
        <section
          aria-label="Termín, místo a účast"
          className="flex flex-col gap-5"
        >
          {parts.hiddenNotice}
          {parts.capacity}
          {/* what to do about the missing people, right under how many are missing */}
          {parts.promotionOffer}
          {isManagementFirst ? parts.participants : null}
          {parts.facts}
          {parts.map}
          {parts.calendar}
          {parts.organizerActions}
        </section>
        {parts.about}
        {parts.messages}
        {isManagementFirst ? null : parts.participants}
        {parts.organizer}
        {parts.cancelSection}
        {parts.similar}
        {parts.report}
        {/* Figma: Lišta s akcí — above the bottom navigation, it stays while
            scrolling; empty (a cancelled event for a visitor) it isn't drawn */}
        <div
          data-toast-clear
          className={cn(
            "sticky bottom-16 -mx-4 border-t border-border bg-background px-4 py-3 empty:hidden",
            // below the minimum (PO-06, #533, review #538): the state on its line, then one row —
            // the main „Sdílet odkaz“ first, „Odhlásit se“ a ghost beside it — so the bar stays
            // as short as the #469 bar with two lines, every target 40 px tall
            isShareNudged &&
              "flex flex-wrap items-center gap-x-2 gap-y-3 [&_[data-participation=leave]]:order-last [&_[data-participation=state]]:basis-full [&>[data-slot=participation]]:contents",
          )}
        >
          {parts.participation}
          {isShareNudged ? (
            <ShareEventButton
              event={event}
              label="Sdílet odkaz"
              variant="default"
              className="flex-1"
            />
          ) : null}
        </div>
      </article>
    </>
  )
}
