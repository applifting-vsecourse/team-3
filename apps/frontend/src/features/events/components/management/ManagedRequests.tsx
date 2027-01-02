import { useId, useRef, useState } from "react"
import { Link } from "@tanstack/react-router"
import { Check, RefreshCw, X } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { PersonRow } from "@/components/PersonRow/PersonRow"
import { formatRequestTime } from "@/components/RequestDecision/formatRequestTime"
import { RejectRequestDialog } from "@/components/RequestDecision/RejectRequestDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
import { personLabel } from "@/lib/person"
import { cn } from "@/lib/utils"

import type { EventRequest } from "@/features/events/api/eventSchemas"

type ManagedRequestsProps = {
  /** undefined until they load */
  requests: EventRequest[] | undefined
  error: Error | undefined
  onRetry: () => void
  /** In a tab on a phone the tab names the list: there the heading is for screen readers only (#371). */
  isHeadingHiddenOnPhone?: boolean
  /** False once the event has started: nothing can be decided any more. */
  canDecide: boolean
  /** No place left: approving waits until someone leaves; rejecting still works. */
  isFull: boolean
  /** The event, for the way to raise its maximum when it is full (#167). */
  eventId: string
  /** A decision is on its way: no other is sent before it's back (a second click would only fail). */
  isDeciding: boolean
  /**
   * Resolves once the decision is saved; rejects when it isn't (the page's
   * toast says why), and the rejection dialog stays open to try again.
   */
  onDecide: (request: EventRequest, decision: "approve" | "reject") => Promise<unknown>
  /** Places left; null or left out: no maximum. */
  freeSpots?: number | null
  /**
   * Approves the selected requests at once (#60), all or none; without it there is
   * no selecting. Rejects when it isn't saved (the page's toast says why).
   */
  onApproveMany?: (requests: EventRequest[]) => Promise<unknown>
}

/**
 * Requests waiting for the organizer (Figma D-03, #53), oldest first, each
 * approved or rejected on its own, or the selected ones approved at once (#60), with the applicant's
 * message in quotes (#175).
 * Rejecting can't be taken back, so it asks first and says what the
 * applicant will see (#185); approving is one click.
 */
export function ManagedRequests({
  requests,
  error,
  onRetry,
  isHeadingHiddenOnPhone = false,
  canDecide,
  isFull,
  eventId,
  isDeciding,
  onDecide,
  freeSpots = null,
  onApproveMany,
}: ManagedRequestsProps) {
  const headingId = useId()
  // kept after closing, so the dialog's text doesn't vanish while it fades out
  const [rejecting, setRejecting] = useState<EventRequest | null>(null)
  const [isRejectOpen, setIsRejectOpen] = useState(false)
  // the focus comes back here after a rejection: the rejected row is gone (review #318)
  const sectionRef = useRef<HTMLElement>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const canSelect =
    Boolean(onApproveMany) && canDecide && !isFull && requests !== undefined && requests.length > 1
  // only what is still waiting: a request withdrawn meanwhile drops out
  const selected = canSelect ? requests.filter(({ id }) => selectedIds.includes(id)) : []
  const isOverCapacity = freeSpots !== null && selected.length > freeSpots
  const approveSelected = () => {
    onApproveMany?.(selected).then(
      () => {
        setSelectedIds([])
        // the button's rows are gone
        sectionRef.current?.focus()
      },
      () => {
        // the page's toast says why; the selection stays
      },
    )
  }
  return (
    <section
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="flex flex-col gap-3 outline-none"
    >
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-x-3 gap-y-1",
          canSelect && "min-h-11",
        )}
      >
        <h2
          id={headingId}
          className={cn(
            "text-lg font-semibold tracking-tight",
            isHeadingHiddenOnPhone && "max-md:sr-only",
          )}
        >
          {requests ? `Žádosti (${requests.length})` : "Žádosti"}
        </h2>
        {canSelect ? (
          <>
            <label
              htmlFor={`${headingId}-all`}
              // under the heading; on a phone, where the tab names the list, beside the button
              className="flex min-h-11 items-center gap-3 text-sm md:order-last md:basis-full"
            >
              <Checkbox
                id={`${headingId}-all`}
                checked={
                  selected.length === requests.length
                    ? true
                    : selected.length > 0
                      ? "indeterminate"
                      : false
                }
                disabled={isDeciding}
                onCheckedChange={(checked) =>
                  setSelectedIds(checked === true ? requests.map(({ id }) => id) : [])
                }
              />
              Vybrat všechny
            </label>
            <Button
              size="lg"
              variant="outline"
              className="h-11"
              disabled={isDeciding || selected.length === 0 || isOverCapacity}
              onClick={approveSelected}
            >
              <Check />
              Schválit vybrané ({selected.length})
            </Button>
          </>
        ) : null}
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Žádosti se nepodařilo načíst</AlertTitle>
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
      ) : !requests ? (
        <div
          aria-busy
          aria-label="Načítám žádosti"
          className="flex flex-col gap-3"
        >
          {[0, 1].map((row) => (
            <div
              key={row}
              className="flex items-center gap-3"
            >
              <Skeleton className="size-10 rounded-full" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          ))}
        </div>
      ) : requests.length === 0 ? (
        <p className="text-muted-foreground">Žádné žádosti o účast teď nečekají.</p>
      ) : (
        <>
          {!canDecide ? (
            <p className="text-sm text-muted-foreground">
              Akce už začala, žádosti už vyřídit nejde.
            </p>
          ) : isFull ? (
            <p className="text-sm text-muted-foreground">
              Akce je plná. Schválit půjde, až se uvolní místo nebo{" "}
              <Link
                to={ROUTES.editEvent}
                params={{ eventId }}
                className="font-medium text-foreground underline underline-offset-4"
              >
                zvýšíš maximum
              </Link>
              .
            </p>
          ) : null}
          {isOverCapacity ? (
            <p
              role="status"
              className="text-sm text-muted-foreground"
            >
              Tolik volných míst na akci není (volných: {freeSpots}, vybraných žádostí:{" "}
              {selected.length}). Najednou se neschválí žádná, uber z výběru.
            </p>
          ) : null}
          <ul className="flex flex-col">
            {requests.map((request) => (
              <li
                key={request.id}
                className="flex items-start py-3"
              >
                {canSelect ? (
                  <label
                    htmlFor={`${headingId}-${request.id}`}
                    // the 44 px target reaches left, so the box stands under „Vybrat všechny“
                    className="-ml-3 flex size-11 shrink-0 items-center justify-center"
                  >
                    <Checkbox
                      id={`${headingId}-${request.id}`}
                      aria-label={`Vybrat žádost: ${personLabel(request)}`}
                      checked={selectedIds.includes(request.id)}
                      disabled={isDeciding}
                      onCheckedChange={(checked) =>
                        setSelectedIds((ids) =>
                          checked === true
                            ? [...ids, request.id]
                            : ids.filter((id) => id !== request.id),
                        )
                      }
                    />
                  </label>
                ) : null}
                <PersonRow
                  className="flex-1"
                  name={request.nickname}
                  fullName={request.fullName}
                  userId={request.id}
                  description={formatRequestTime(request.requestedAt)}
                  quote={request.message}
                  actions={
                    canDecide ? (
                      <>
                        <Button
                          variant="ghost"
                          size="lg"
                          // under the text, its icon stands where the text starts
                          className="h-11 @max-lg:-ml-4"
                          disabled={isDeciding}
                          aria-label={`Zamítnout žádost: ${personLabel(request)}`}
                          onClick={() => {
                            setRejecting(request)
                            setIsRejectOpen(true)
                          }}
                        >
                          <X />
                          Zamítnout
                        </Button>
                        <Button
                          variant="outline"
                          size="lg"
                          className="h-11"
                          disabled={isDeciding || isFull}
                          aria-label={`Schválit žádost: ${personLabel(request)}`}
                          onClick={() =>
                            onDecide(request, "approve").catch(() => {
                              // the page's toast says why
                            })
                          }
                        >
                          <Check />
                          Schválit
                        </Button>
                      </>
                    ) : undefined
                  }
                />
              </li>
            ))}
          </ul>
        </>
      )}
      <RejectRequestDialog
        isOpen={isRejectOpen}
        onOpenChange={setIsRejectOpen}
        isPending={isDeciding}
        fallbackFocusRef={sectionRef}
        // what ParticipationAction shows them; no e-mail goes out yet (#177)
        description={`${rejecting ? personLabel(rejecting) : ""} uvidí na detailu akce, že žádost byla zamítnuta, a novou na tuhle akci už poslat nepůjde.`}
        onConfirm={() => (rejecting ? onDecide(rejecting, "reject") : Promise.resolve())}
      />
    </section>
  )
}
