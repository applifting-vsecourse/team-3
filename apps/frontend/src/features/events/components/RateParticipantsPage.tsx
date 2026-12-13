import { memo, useCallback, useId, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Info, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { ConfirmLeaveDialog } from "@/components/ConfirmLeaveDialog/ConfirmLeaveDialog"
import { PageBand } from "@/components/PageBand/PageBand"
import { PersonRow } from "@/components/PersonRow/PersonRow"
import { RatingStars } from "@/components/RatingStars/RatingStars"
import { Seo } from "@/components/Seo"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useConfirmLeave } from "@/hooks/useConfirmLeave"
import { apiErrorCode, HTTPError } from "@/lib/api-client"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import type { EventDetail } from "@/features/events/api/eventSchemas"
import { participantRatingsQueryOptions } from "@/features/events/api/ratingQueryOptions"
import {
  RATING_COMMENT_MAX_LENGTH,
  RATING_WINDOW_DAYS,
  type ParticipantRatingInput,
  type ParticipantRatings,
  type ParticipantRatingsRefusal,
} from "@/features/events/api/ratingSchemas"
import { PastEventCard } from "@/features/events/components/PastEventCard"
import { RATE_CRUMBS } from "@/features/events/components/RateEventPage"
import { RatingExplained } from "@/features/events/components/RatingExplained"
import { useEventDetail } from "@/features/events/hooks/useEventDetail"
import { useRateParticipants } from "@/features/events/hooks/useRateParticipants"
import { formatUntilDay } from "@/features/events/lib/formatEvent"
import { MANAGEMENT_ANCHORS } from "@/features/events/lib/manageEvent"
import {
  applyCommonToAll,
  countUnsavedRatings,
  effectiveStars,
  initialForm,
  ownRatedCount,
  reconcileRows,
  rowDescription,
  savedRows,
  snapshotKey,
  toInputs,
  unsavedRatingsLossLine,
  type CommonRating,
  type ParticipantRow,
} from "@/features/events/lib/participantRatingsForm"
import { ratingBandLine } from "@/features/events/lib/rating"
import { NOT_RATABLE } from "@/features/events/lib/ratingRefusal"

type RateParticipantsPageProps = {
  eventId: string
  /** The signed-in user; the API refuses anyone but the organizer who created it (NOT_ORGANIZER). */
  viewerId: string
  /** After saving: the participants' public profiles show the ratings. */
  onSaved?: () => Promise<void>
}

/**
 * /akce/:id/hodnoceni-ucastniku for the organizer (Figma D-05, D-05d; B-060, #66), from the
 * event's management; /akce/:id/hodnoceni sends them here. „Všem stejně“ – 5★ to start with and
 * one comment – and each approved participant, who follows it („Jako všichni“) or gets their own
 * stars and comment. One save for the whole list. The event comes from its detail, which its
 * organizer always sees.
 */
export function RateParticipantsPage({ eventId, viewerId, onSaved }: RateParticipantsPageProps) {
  const detail = useEventDetail(eventId, viewerId)
  const query = useQuery(participantRatingsQueryOptions(eventId, viewerId))
  const event = detail.event
  // back to the event's detail, for anyone: the organizer's management is part of it (#557)
  const back = {
    to: ROUTES.eventDetail,
    params: { eventId },
    fallbackLabel: "Detail akce",
    label: "Detail akce",
  } as const

  return (
    <>
      <Seo title="Ohodnotit účastníky" />
      <PageBand
        title="Ohodnoť účastníky"
        // Figma D-05d: „Volejbal na Letné · Po 19. 10. · Sportovní areál Letná, Praha 7 · …“
        description={event ? ratingBandLine(event) : undefined}
        back={back}
        breadcrumbs={RATE_CRUMBS}
        // a form: on a phone one bar with the arrow and the title (Figma D-05, Header/Sub)
        isCompactOnMobile
      />
      <div className={cn(PAGE_WITH_NAV, "gap-6")}>
        {/* by priority (review #322): an answer that explains, then one to try again */}
        {apiErrorCode(query.error) === "NOT_ORGANIZER" ? (
          // the API's message says the same as the title: the way on instead. Said so it is
          // true for anyone who isn't the organizer (#451): the rating page itself says why
          // someone who wasn't there can't rate
          <RatingExplained title="Účastníky hodnotí jen organizátor akce">
            Akci a jejího organizátora hodnotí účastníci.{" "}
            <Link
              to={ROUTES.rateEvent}
              params={{ eventId }}
              className="font-medium underline underline-offset-4"
            >
              Ohodnotit akci
            </Link>
            .
          </RatingExplained>
        ) : detail.isNotFound || isNotFound(query.error) ? (
          <RatingExplained title="Akce neexistuje">
            <Link
              to={ROUTES.events}
              className="font-medium underline underline-offset-4"
            >
              Prohlédni si akce
            </Link>
          </RatingExplained>
        ) : query.error || detail.error ? (
          <LoadError
            error={query.error ?? detail.error}
            // only what failed is read again
            retry={() => {
              if (query.error) void query.refetch()
              if (detail.error) detail.retry()
            }}
          />
        ) : !query.data || !event ? (
          <Loading />
        ) : query.data.refusal ? (
          <NotRatable
            event={event}
            data={query.data}
            refusal={query.data.refusal}
          />
        ) : query.data.participants.length === 0 ? (
          <RatingExplained title="Není koho hodnotit">
            {/* someone in the app came besides the organizer, yet nobody is listed: their
                accounts are gone since, and a deleted account isn't rated (QA-A170) */}
            {event.approvedCount - (event.myParticipation === "approved" ? 1 : 0) > 0
              ? "Ostatní účastníci si mezitím smazali účet."
              : event.offAppCount > 0
                ? "Na akci byli kromě tebe jen lidé mimo aplikaci, ty se nehodnotí."
                : "Na akci kromě tebe nikdo nebyl."}{" "}
            <Link
              to={ROUTES.eventDetail}
              params={{ eventId }}
              hash={MANAGEMENT_ANCHORS.section}
              className="font-medium underline underline-offset-4"
            >
              Zpět na akci
            </Link>
          </RatingExplained>
        ) : (
          <RateParticipantsForm
            event={event}
            data={query.data}
            eventId={eventId}
            viewerId={viewerId}
            onSaved={onSaved}
          />
        )}
      </div>
    </>
  )
}

const COMMENT_TOO_LONG = `Komentář může mít nejvýš ${RATING_COMMENT_MAX_LENGTH} znaků`

function RateParticipantsForm({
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

const ParticipantItem = memo(function ParticipantItem({
  row,
  stars,
  error,
  commentError,
  onStars,
  onOpenComment,
  onComment,
}: {
  row: ParticipantRow
  stars: number
  /** The API's refusal about this participant: about their rating. */
  error: string | undefined
  /** About their own comment (too long): at the comment, as the common one has it. */
  commentError: string | undefined
  onStars: (id: string, stars: number) => void
  onOpenComment: (id: string, stars: number) => void
  onComment: (id: string, comment: string) => void
}) {
  const nameId = useId()
  const commentId = useId()
  const errorId = useId()
  const commentErrorId = useId()
  return (
    <li className="flex flex-col gap-1 border-b border-border py-3 last:border-b-0">
      <PersonRow
        name={row.name}
        userId={row.id}
        description={rowDescription(row)}
      />
      <span
        id={nameId}
        className="sr-only"
      >
        Hodnocení: {row.name}
      </span>
      {row.isDeleted || row.isLeftOut ? null : (
        <>
          <RatingStars
            value={stars}
            onChange={(value) => onStars(row.id, value)}
            aria-labelledby={nameId}
            aria-describedby={error ? errorId : undefined}
            aria-invalid={Boolean(error)}
          />
          {row.isCommentOpen ? (
            <div className="flex flex-col gap-2 pt-1">
              <Label htmlFor={commentId}>Vlastní komentář (nepovinné)</Label>
              <Textarea
                id={commentId}
                className="min-h-24"
                value={row.comment}
                aria-invalid={Boolean(commentError)}
                aria-describedby={commentError ? commentErrorId : undefined}
                onChange={(changeEvent) => onComment(row.id, changeEvent.target.value)}
              />
              {commentError ? (
                <p
                  id={commentErrorId}
                  className="text-sm text-destructive"
                >
                  {commentError}
                </p>
              ) : null}
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="h-11 w-fit"
              onClick={() => onOpenComment(row.id, stars)}
            >
              Přidat vlastní komentář
            </Button>
          )}
        </>
      )}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
    </li>
  )
})

/** The participant a refusal is about, when the API names one (#66). */
function participantOf(error: { data?: unknown }): string | undefined {
  const data = error.data
  if (typeof data !== "object" || data === null || !("participantId" in data)) return undefined
  return typeof data.participantId === "string" ? data.participantId : undefined
}

function NotRatable({
  event,
  data,
  refusal,
}: {
  event: EventDetail
  data: ParticipantRatings
  refusal: ParticipantRatingsRefusal
}) {
  const { title, body } = NOT_RATABLE[refusal]
  const rated = data.participants.filter((participant) => participant.rating !== null).length
  return (
    <div className="flex flex-col gap-6 md:max-w-xl">
      {/* the past event's card would say it took place (review #322) */}
      {refusal === "EVENT_NOT_ENDED" ? null : (
        <PastEventCard
          event={event}
          isLinked={false}
        />
      )}
      <Alert variant="neutral">
        <Info />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          <p>
            {body}
            {rated > 0 ? ` Hodnocení má ${rated} z ${data.participants.length} účastníků.` : null}
          </p>
          <p className="pt-1">
            <Link
              to={ROUTES.eventDetail}
              params={{ eventId: event.id }}
              hash={MANAGEMENT_ANCHORS.section}
              className="font-medium underline underline-offset-4"
            >
              Zpět na akci
            </Link>
          </p>
        </AlertDescription>
      </Alert>
    </div>
  )
}

function Loading() {
  return (
    <div
      role="status"
      aria-label="Načítám účastníky"
      className="grid gap-8 md:grid-cols-2 md:gap-12"
    >
      <div className="flex flex-col gap-6">
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-48" />
      </div>
      <Skeleton className="h-64" />
    </div>
  )
}

const isNotFound = (error: Error | null) =>
  error instanceof HTTPError && error.response.status === 404

function LoadError({ error, retry }: { error: Error | undefined; retry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 py-6"
    >
      <p className="text-sm text-destructive">{error?.message}</p>
      <Button
        variant="outline"
        onClick={retry}
      >
        Zkusit znovu
      </Button>
    </div>
  )
}

const people = (count: number): string => (count === 1 ? "1 člověka" : `${count} lidí`)

/**
 * „Použít pro všechny“. When somebody has their own stars or comment, it asks first: applying
 * overwrites them and there is no way back (QA-A039).
 */
function ApplyToAllButton({ ownCount, onApply }: { ownCount: number; onApply: () => void }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-11 w-full"
        onClick={() => (ownCount > 0 ? setIsOpen(true) : onApply())}
      >
        Použít pro všechny
      </Button>
      <Dialog
        open={isOpen}
        onOpenChange={setIsOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Přepsat vlastní hodnocení u {people(ownCount)}?</DialogTitle>
            <DialogDescription>
              Jejich vlastní hvězdičky a komentáře nahradí hodnocení pro všechny. Vrátit to nepůjde.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Zpět</Button>
            </DialogClose>
            <Button
              onClick={() => {
                onApply()
                setIsOpen(false)
              }}
            >
              Přepsat
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
