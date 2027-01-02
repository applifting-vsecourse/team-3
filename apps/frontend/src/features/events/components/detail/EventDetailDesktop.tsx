import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { SaveEventToggle } from "@/features/events/components/card/SaveEventToggle"

import type { EventDetailLayoutProps } from "./eventDetailLayout"
import { ShareEventButton } from "./ShareEventButton"

/** The content on the left, the panel with the action on the right. */
export function EventDetailDesktop({
  event,
  parts,
  save,
  isShareInAction,
  isShareNudged,
}: EventDetailLayoutProps) {
  return (
    <>
      {parts.band}
      <div className={PAGE}>
        <article className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-12">
          <div className="flex flex-col gap-6">
            {parts.photo}
            {parts.about}
            {parts.messages}
            {parts.participants}
            {parts.organizer}
            {parts.cancelSection}
            {parts.similar}
            {parts.report}
          </div>
          {/* Figma: Panel akce — the buttons first, „Sdílet odkaz“ among them, the action's
              note last (A-05d, A-05ad): the action's column is laid into the panel's */}
          <section
            aria-label="Termín, místo a účast"
            className={cn(
              "flex w-100 flex-col gap-4 rounded-2xl border border-card-border bg-card p-6 text-card-foreground [&_[data-slot=participation-note]]:order-last [&>[data-slot=participation]]:contents",
              // the main „Sdílet odkaz“ before the ghost „Odhlásit se“ (review #538)
              isShareNudged && "[&_[data-participation=leave]]:order-last",
            )}
          >
            {parts.hiddenNotice}
            {parts.capacity}
            {parts.promotionOffer}
            {parts.facts}
            {parts.map}
            {parts.participation}
            {isShareInAction ? null : parts.calendar}
            {/* the bookmark never takes a row of its own: it sits beside „Sdílet odkaz“, or beside
                the calendar when the organizer's next step already shares the link */}
            <div className="flex gap-2 empty:hidden">
              {isShareInAction ? (
                parts.calendar && <div className="min-w-0 flex-1">{parts.calendar}</div>
              ) : (
                <ShareEventButton
                  event={event}
                  label="Sdílet odkaz"
                  variant={isShareNudged ? "default" : undefined}
                  className="flex-1"
                />
              )}
              {save ? (
                <SaveEventToggle
                  {...save}
                  placement="panel"
                />
              ) : null}
            </div>
            {parts.organizerActions}
          </section>
        </article>
      </div>
    </>
  )
}
