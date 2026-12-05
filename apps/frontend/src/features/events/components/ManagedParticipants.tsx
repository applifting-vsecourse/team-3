import { useId, useRef, useState } from "react"
import { RefreshCw } from "lucide-react"

import { PersonRow } from "@/components/PersonRow/PersonRow"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { personLabel } from "@/lib/person"
import { cn } from "@/lib/utils"

import type { EventParticipant } from "@/features/events/api/eventSchemas"
import { RemoveParticipantDialog } from "@/features/events/components/RemoveParticipantDialog"

type ManagedParticipantsProps = {
  /** undefined until they load */
  participants: EventParticipant[] | undefined
  error: Error | undefined
  onRetry: () => void
  /** In a tab on a phone the tab names the list: there the heading is for screen readers only (#371). */
  isHeadingHiddenOnPhone?: boolean
  /** A cancelled event gets nobody new: an empty list says nobody was in (#183). */
  isCancelled?: boolean
  /** Those who can't be removed: the organizer and the viewer themselves. */
  keptIds?: string[]
  /** A removal is on its way. */
  isRemoving?: boolean
  /**
   * Removing a participant (#60), left out when nobody can be removed (the event
   * started or is cancelled). Resolves once saved; rejects when it isn't.
   */
  onRemove?: (participant: EventParticipant) => Promise<unknown>
}

/**
 * Who is coming, on the organizer's management page (Figma D-03, #43), in
 * the order they got their place. Waiting requests are ManagedRequests
 * (#53). Removing someone asks first (#60).
 */
export function ManagedParticipants({
  participants,
  error,
  onRetry,
  isHeadingHiddenOnPhone = false,
  isCancelled = false,
  keptIds = [],
  isRemoving = false,
  onRemove,
}: ManagedParticipantsProps) {
  const headingId = useId()
  // kept after closing, so the dialog's text doesn't vanish while it fades out
  const [removing, setRemoving] = useState<EventParticipant | null>(null)
  const [isRemoveOpen, setIsRemoveOpen] = useState(false)
  // the focus comes back here after a removal: the removed row is gone
  const sectionRef = useRef<HTMLElement>(null)
  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="flex flex-col gap-3 outline-none"
    >
      <h2
        id={headingId}
        className={cn(
          "text-lg font-semibold tracking-tight",
          isHeadingHiddenOnPhone && "max-md:sr-only",
        )}
      >
        Účastníci{" "}
        {participants ? (
          <span className="font-normal text-muted-foreground">{participants.length}</span>
        ) : null}
      </h2>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Účastníky se nepodařilo načíst</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-3">
            {/* ky's message is a URL and a status code; it stays in the console */}
            <span>Zkontroluj připojení a zkus to znovu.</span>
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
            >
              <RefreshCw className="size-4" />
              Zkusit znovu
            </Button>
          </AlertDescription>
        </Alert>
      ) : !participants ? (
        <div
          aria-busy
          aria-label="Načítám účastníky"
          className="flex flex-col gap-3"
        >
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="flex items-center gap-3"
            >
              <Skeleton className="size-10 rounded-full" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ))}
        </div>
      ) : participants.length === 0 ? (
        <p className="text-muted-foreground">
          {isCancelled
            ? "Na akci nikdo nebyl přihlášený."
            : "Až se někdo přihlásí, uvidíš ho tady."}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {participants.map((participant) => (
            <li key={participant.id}>
              <PersonRow
                name={participant.nickname}
                fullName={participant.fullName}
                userId={participant.id}
                actions={
                  onRemove && !keptIds.includes(participant.id) ? (
                    <Button
                      variant="outline"
                      size="lg"
                      className="h-11"
                      disabled={isRemoving}
                      aria-label={`Odebrat z akce: ${personLabel(participant)}`}
                      onClick={() => {
                        setRemoving(participant)
                        setIsRemoveOpen(true)
                      }}
                    >
                      Odebrat
                    </Button>
                  ) : undefined
                }
              />
            </li>
          ))}
        </ul>
      )}
      <RemoveParticipantDialog
        isOpen={isRemoveOpen}
        onOpenChange={setIsRemoveOpen}
        name={removing ? personLabel(removing) : ""}
        isPending={isRemoving}
        fallbackFocusRef={sectionRef}
        onConfirm={() => (removing && onRemove ? onRemove(removing) : Promise.resolve())}
      />
    </section>
  )
}
