import { Ban } from "lucide-react"

import { CapacityBar } from "@/components/CapacityBar/CapacityBar"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { gatheredLabel, missedMinimumLabel, takenCount, wasHeld } from "@/lib/occupancy"

import type { EventDetail } from "@/features/events/api/eventSchemas"

type EventCapacityProps = { event: EventDetail; isDesktop: boolean; isOver: boolean }

/** How full the event is, or how it ended, or that it is cancelled and why. */
export function EventCapacity({ event, isDesktop, isOver }: EventCapacityProps) {
  const isCancelled = event.status === "cancelled"
  if (isCancelled) {
    return (
      // instead of the capacity: „Chybí ještě 2“ would read as if it still happens
      // (Figma A-05 · Stavy › Zrušená akce, Alert Destructive)
      <Alert variant="destructive">
        <Ban />
        <AlertTitle>Akce je zrušená</AlertTitle>
        {event.cancelReason ? (
          <AlertDescription className="whitespace-pre-line">{event.cancelReason}</AlertDescription>
        ) : null}
      </Alert>
    )
  }
  if (isOver) {
    return (
      // instead of the bar, how it ended (Figma A-05h, #61): „Proběhlo · Sešlo se 5 lidí“, or
      // below its minimum „Nekonalo se · Do minima chyběli 2 lidé“
      <div className="flex items-center gap-2">
        <StatusBadge status={{ kind: wasHeld(event) ? "past" : "not-held" }} />
        <span className="text-sm text-muted-foreground">
          {wasHeld(event) ? gatheredLabel(takenCount(event)) : missedMinimumLabel(event)}
        </span>
      </div>
    )
  }
  return (
    <CapacityBar
      // a phone has no panel: the bar lies on the page
      surface={isDesktop ? "card" : "background"}
      approvedCount={event.approvedCount}
      offAppCount={event.offAppCount}
      minParticipants={event.minParticipants}
      maxParticipants={event.maxParticipants}
      missingToMin={event.missingToMin}
      freeSpots={event.freeSpots}
      isFull={event.isFull}
    />
  )
}
