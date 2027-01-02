import { Link } from "@tanstack/react-router"
import { Eye, Loader2, Pencil } from "lucide-react"

import { ROUTES } from "@/app/routes"
import {
  DESTRUCTIVE_TRIGGER_CLASS,
  DestructiveSection,
} from "@/components/DestructiveSection/DestructiveSection"
import { BandButton } from "@/components/PageBand/BandButton"
import { Button } from "@/components/ui/button"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { cancelPromotionNote } from "@/features/events/lib/cancelPromotionNote"
import { editRefusal } from "@/features/events/lib/editRefusal"

import { CANCEL_EVENT_NOTICE, CancelEventDialog } from "./CancelEventDialog"
import { HideEventDialog } from "./HideEventDialog"
import { RepeatEventButton } from "./RepeatEventButton"

type EventActionsProps = {
  event: EventDetail
  isModerating: boolean
  onHide: (reason: string) => Promise<unknown>
  onUnhide: () => void
  /** For tests. */
  now?: Date
}

/**
 * What the viewer may do with the event in the detail's panel, under its buttons: who manages
 * it may „Zopakovat akci“ (PO-11, #534), a past one too — a row (N39) — and the superadmin
 * „Deaktivovat“, or „Obnovit“ on a deactivated event (#308). „Upravit akci“ is in the band
 * (`EventEditButton`), „Zrušit akci“ at the bottom (`EventCancelSection`). Nothing for anyone
 * else.
 */
export function EventActions({ event, isModerating, onHide, onUnhide }: EventActionsProps) {
  const canHide = event.canModerate && event.status === "published"
  // review #706: an event of a deactivated group comes back with its group, not alone
  const canUnhide = event.canModerate && event.status === "hidden" && !event.hiddenWithGroup
  const canRepeat = event.canManage && event.status !== "hidden"
  if (!canHide && !canUnhide && !canRepeat) return null

  return (
    <div className="flex flex-col gap-3">
      {canRepeat ? (
        <RepeatEventButton
          eventId={event.id}
          isRow
        />
      ) : null}
      {canHide || canUnhide ? (
        <div className="flex flex-wrap gap-3">
          {canHide ? (
            <HideEventDialog
              isPending={isModerating}
              onHide={onHide}
            />
          ) : null}
          {canUnhide ? (
            <Button
              variant="outline"
              disabled={isModerating}
              onClick={onUnhide}
            >
              {isModerating ? <Loader2 className="size-4 animate-spin" /> : <Eye />}
              Obnovit
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/**
 * „Upravit akci“ beside the title in the band (N39, Figma A-05od): for whoever may edit it now
 * (#41, the superadmin too, #308) — an outline button on desktop, its pencil alone on a phone.
 */
export function EventEditButton({ event, now = new Date() }: { event: EventDetail; now?: Date }) {
  if (editRefusal(event, now) !== null) return null
  return (
    <BandButton
      asChild
      variant="outline"
      // a fill, so the motif's lime ring doesn't run through the label
      className="bg-hero max-md:size-11 max-md:px-0"
    >
      <Link
        to={ROUTES.editEvent}
        params={{ eventId: event.id }}
      >
        <Pencil />
        <span className="max-md:sr-only">Upravit akci</span>
      </Link>
    </BandButton>
  )
}

/**
 * „Zrušit akci“ for who manages it while it can still change (#52), alone at the bottom of the
 * content (N39, Figma A-05od): what follows in one sentence, the dialog asks for the reason.
 */
export function EventCancelSection({
  event,
  isCancelling,
  onCancel,
  now = new Date(),
}: {
  event: EventDetail
  isCancelling: boolean
  onCancel: (reason: string) => Promise<unknown>
  now?: Date
}) {
  if (!event.canManage || editRefusal(event, now) !== null) return null
  return (
    <DestructiveSection
      title="Zrušit akci"
      description={CANCEL_EVENT_NOTICE}
    >
      <CancelEventDialog
        isPending={isCancelling}
        onCancel={onCancel}
        triggerVariant="ghost"
        promotionNote={cancelPromotionNote(event)}
        className={DESTRUCTIVE_TRIGGER_CLASS}
      />
    </DestructiveSection>
  )
}
