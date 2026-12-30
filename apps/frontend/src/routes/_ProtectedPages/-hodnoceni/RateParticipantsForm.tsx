import { useCallback, useId, useMemo, useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import { ConfirmLeaveDialog } from "@/components/ConfirmLeaveDialog/ConfirmLeaveDialog"
import { RatingStars } from "@/components/RatingStars/RatingStars"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useConfirmLeave } from "@/hooks/useConfirmLeave"
import { cn } from "@/lib/utils"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import {
  RATING_COMMENT_MAX_LENGTH,
  RATING_WINDOW_DAYS,
  type ParticipantRatingInput,
  type ParticipantRatings,
} from "@/features/events/api/ratingSchemas"
import { PastEventCard } from "@/features/events/components/card/PastEventCard"
import { useRateParticipants } from "@/features/events/hooks/useRateParticipants"
import { formatUntilDay } from "@/features/events/lib/formatEvent"
import {
  applyCommonToAll,
  countUnsavedRatings,
  effectiveStars,
  initialForm,
  ownRatedCount,
  reconcileRows,
  savedRows,
  snapshotKey,
  toInputs,
  unsavedRatingsLossLine,
  type CommonRating,
  type ParticipantRow,
} from "@/features/events/lib/participantRatingsForm"

import { ApplyToAllButton } from "./ApplyToAllButton"
import { ParticipantItem } from "./ParticipantItem"

const COMMENT_TOO_LONG = `Komentář může mít nejvýš ${RATING_COMMENT_MAX_LENGTH} znaků`

export function RateParticipantsForm({
  event,
  data,
  eventId,
  viewerId,
  onSaved,
}: {
  event: EventDetail
  data: ParticipantRatings
  eventId: string
  viewerId: string
  onSaved?: () => Promise<void>
}) {
  const save = useRateParticipants(eventId, viewerId, onSaved)
  // „Všem stejně“ and the rows, read back from what was saved (review #322)
  const [start] = useState(() => initialForm(data.participants))
  const [common, setCommon] = useState<CommonRating>(start.common)
  const [rows, setRows] = useState<ParticipantRow[]>(start.rows)
  // a refusal about one participant, shown at their row (SELF_RATING, NOT_APPROVED, RATING_DELETED)
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  // a fresh list (another tab saved, or re-read after a refusal) reaches the form (review #322);
  // set while rendering, as React recommends for state that follows a prop
  const dataKey = snapshotKey(data.participants)
  const [seenKey, setSeenKey] = useState(dataKey)
  if (dataKey !== seenKey) {
    setSeenKey(dataKey)
    setRows(reconcileRows(rows, data.participants, common))
    // a refusal stays told only at a rating deleted meanwhile; whoever is in again starts clean
    const deleted = new Set(
      data.participants.filter((one) => one.ratingDeleted).map((one) => one.id),
    )
    setRowErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => deleted.has(id))),
    )
  }
  const [isSubmitted, setIsSubmitted] = useState(false)
  // what the last save sent: the page holds it, even before the list is read again
  const [lastSaved, setLastSaved] = useState<ParticipantRatingInput[] | null>(null)
  const unsavedCount = useMemo(
    () => countUnsavedRatings({ rows, common, participants: data.participants, lastSaved }),
    [rows, common, data.participants, lastSaved],
  )
  // the one save is for everyone: a profile link, „Zpět“ or the navigation would drop the
  // ratings (#332); while saving there is nothing to ask, they are on their way
  const leave = useConfirmLeave(unsavedCount > 0 && !save.isPending)
  const unsavedId = useId()
  const commonQuestionId = useId()
  const commonCommentId = useId()
  const commonHintId = useId()

  // stable, so a row re-renders only when it changes: typing the common comment doesn't redraw
  // every participant (up to the event's maximum) on each key (re-review #322)
  const update = useCallback((id: string, change: (row: ParticipantRow) => ParticipantRow) => {
    setRows((current) => current.map((row) => (row.id === id ? change(row) : row)))
    // the row changed: its error may no longer hold (review #322)
    setRowErrors(({ [id]: _changed, ...rest }) => rest)
  }, [])
  const onStars = useCallback(
    (id: string, stars: number) =>
      update(id, (current) => ({ ...current, mode: "own", stars, isEdited: true })),
    [update],
  )
  const onOpenComment = useCallback(
    // the stars it shows now become its own
    (id: string, stars: number) =>
      update(id, (current) => ({
        ...current,
        mode: "own",
        stars,
        isCommentOwn: true,
        isCommentOpen: true,
        isEdited: true,
      })),
    [update],
  )
  const onComment = useCallback(
    (id: string, comment: string) =>
      update(id, (current) => ({ ...current, comment, isEdited: true })),
    [update],
  )
  const tooLong = (text: string) => text.trim().length > RATING_COMMENT_MAX_LENGTH
  const hasTooLong = tooLong(common.comment) || rows.some((row) => tooLong(row.comment))
  // the group's organizer stars belong to the group; these are the participants' own
  const isGroupEvent = event.group !== null

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(submitEvent) => {
        submitEvent.preventDefault()
        setIsSubmitted(true)
        if (hasTooLong) return
        setRowErrors({})
        const inputs = toInputs(rows, common)
        save.mutateAsync(inputs).then(
          (view) => {
            setLastSaved(inputs)
            // „Jako všichni“ stays so; the own ones are „Uloženo“; a refusal keeps the edits.
            // Without a readable answer the list is read again and shows what is saved.
            setRows((current) => savedRows(current, view?.participants ?? []))
            toast.success("Hodnocení účastníků je uložené")
          },
          (error: Error & { data?: unknown }) => {
            const participantId = participantOf(error)
            if (participantId) {
              // all or nothing: without them the rest can be saved; the list is read again
              setRows((current) =>
                current.map((row) =>
                  row.id === participantId ? { ...row, isLeftOut: true, isEdited: true } : row,
                ),
              )
              setRowErrors({ [participantId]: error.message })
            }
            toast.error(error.message)
          },
        )
      }}
    >
      <div className="grid gap-8 md:grid-cols-2 md:gap-12">
        {/* min-w-0: the card's truncated line would widen the column past a phone's width */}
        <div className="flex min-w-0 flex-col gap-6">
          <PastEventCard
            event={event}
            // the page is the event's own; the card needn't lead back to its detail
            isLinked={false}
          />
          <section className="flex flex-col gap-3">
            <p
              id={commonQuestionId}
              className="text-sm leading-none font-medium"
            >
              Všem stejně
            </p>
            <p className="text-sm text-muted-foreground">
              Vyber hvězdičky a napiš jeden komentář pro všechny. Kdo si zaslouží jiné hodnocení,
              tomu ho níž změníš.
            </p>
            <RatingStars
              value={common.stars}
              onChange={(stars) => setCommon((current) => ({ ...current, stars }))}
              aria-labelledby={commonQuestionId}
            />
            <div className="flex flex-col gap-2">
              <Label htmlFor={commonCommentId}>Komentář pro všechny (nepovinné)</Label>
              <Textarea
                id={commonCommentId}
                className="min-h-24"
                value={common.comment}
                aria-describedby={commonHintId}
                aria-invalid={isSubmitted && tooLong(common.comment)}
                onChange={(changeEvent) =>
                  setCommon((current) => ({ ...current, comment: changeEvent.target.value }))
                }
              />
              <p
                id={commonHintId}
                className={cn(
                  "text-sm",
                  isSubmitted && tooLong(common.comment)
                    ? "text-destructive"
                    : "text-muted-foreground",
                )}
              >
                {isSubmitted && tooLong(common.comment)
                  ? COMMENT_TOO_LONG
                  : "Kdo nedostane vlastní komentář, uvidí u svého hodnocení tenhle."}
              </p>
            </div>
            <ApplyToAllButton
              ownCount={ownRatedCount(rows)}
              onApply={() => setRows((current) => applyCommonToAll(current))}
            />
          </section>
        </div>
        <section
          aria-label={`Účastníci (${rows.length})`}
          className="flex min-w-0 flex-col gap-2"
        >
          <p className="text-sm font-medium">Účastníci ({rows.length})</p>
          <ul className="flex flex-col">
            {rows.map((row) => (
              <ParticipantItem
                key={row.id}
                row={row}
                stars={effectiveStars(row, common)}
                error={rowErrors[row.id]}
                commentError={isSubmitted && tooLong(row.comment) ? COMMENT_TOO_LONG : undefined}
                onStars={onStars}
                onOpenComment={onOpenComment}
                onComment={onComment}
              />
            ))}
          </ul>
        </section>
      </div>
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
        <Button
          type="submit"
          size="lg"
          className="h-11 w-full md:w-fit"
          disabled={save.isPending}
          aria-describedby={unsavedCount > 0 ? unsavedId : undefined}
        >
          {save.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
          Uložit hodnocení
        </Button>
        {/* what leaving would lose (#332), before the question asks; „hodnocení“ for any count */}
        {unsavedCount > 0 ? (
          <p
            id={unsavedId}
            className="text-sm text-muted-foreground"
          >
            Neuloženo: {unsavedCount} hodnocení
          </p>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        Hodnotit jde {RATING_WINDOW_DAYS} dní po akci, tedy {formatUntilDay(data.ratableUntil)}, a
        do té doby hodnocení změníš. Hodnocení i s komentářem se ukáže na veřejném profilu
        účastníka; sebe organizátor nehodnotí.
        {isGroupEvent ? " Hodnocení dáváš za sebe, ne za skupinu." : null}
      </p>
      {/* in a portal, outside the form in the page: its buttons don't submit it */}
      <ConfirmLeaveDialog
        guard={leave}
        description={unsavedRatingsLossLine(unsavedCount)}
      />
    </form>
  )
}

/** The participant a refusal is about, when the API names one (#66). */
function participantOf(error: { data?: unknown }): string | undefined {
  const data = error.data
  if (typeof data !== "object" || data === null || !("participantId" in data)) return undefined
  return typeof data.participantId === "string" ? data.participantId : undefined
}
