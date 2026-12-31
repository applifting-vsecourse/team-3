import { PersonRow } from "@/components/PersonRow/PersonRow"
import { Button } from "@/components/ui/button"
import { personLabel } from "@/lib/person"

import type { EventParticipant } from "@/features/events/api/eventSchemas"

type ParticipantRowProps = {
  participant: EventParticipant
  /** They organize the event and have a place too. */
  isOrganizer: boolean
  /** A removal is on its way, of anyone. */
  isRemoving: boolean
  /** Left out for whoever can't be removed. */
  onRemove?: () => void
}

/** One participant in the organizer's list, with „Odebrat“ at the row's right edge. */
export function ParticipantRow({
  participant,
  isOrganizer,
  isRemoving,
  onRemove,
}: ParticipantRowProps) {
  return (
    <li className="min-w-0">
      <PersonRow
        name={participant.nickname}
        fullName={participant.fullName}
        userId={participant.id}
        description={isOrganizer ? "Pořádá akci" : undefined}
        endAction={
          onRemove ? (
            <Button
              variant="ghost"
              size="lg"
              className="px-3 text-destructive hover:text-destructive"
              disabled={isRemoving}
              aria-label={`Odebrat z akce: ${personLabel(participant)}`}
              onClick={onRemove}
            >
              Odebrat
            </Button>
          ) : undefined
        }
      />
    </li>
  )
}
