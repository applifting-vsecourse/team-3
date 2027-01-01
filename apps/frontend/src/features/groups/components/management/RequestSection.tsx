import { formatRequestDay } from "@/components/RequestDecision/formatRequestTime"
import { Button } from "@/components/ui/button"
import { personLabel } from "@/lib/person"

import type { GroupMemberEntry } from "@/features/groups/api/groupSchemas"
import type { RequestQueue } from "@/features/groups/hooks/useRequestQueue"

import { PersonRowButton } from "./PersonRowButton"
import { RequestCard } from "./RequestCard"

/** The waiting requests: one whole on top, the others under it in the order they came. */
export function RequestSection({
  queue,
  onReject,
  onApproveAll,
}: {
  queue: RequestQueue
  onReject: (request: GroupMemberEntry) => void
  onApproveAll: () => void
}) {
  const { requests, current, others } = queue
  if (!current) return null
  return (
    <section
      aria-labelledby="group-requests"
      className="flex flex-col gap-4"
      {...queue.focusWatch}
    >
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2
          id="group-requests"
          className="type-card-title"
        >
          Žádosti ({requests.length})
        </h2>
        {requests.length > 1 ? (
          <Button
            variant="outline"
            size="lg"
            className="h-11"
            disabled={queue.isAnyDeciding}
            onClick={onApproveAll}
          >
            Schválit všechny
          </Button>
        ) : null}
      </div>
      <RequestCard
        // the next person is another card, not this one rewritten under the focus
        key={current.userId}
        request={current}
        waitingCount={requests.length}
        previousResult={queue.lastResult}
        headingRef={queue.currentHeadingRef}
        isDeciding={queue.isDeciding(current)}
        onApprove={() => void queue.approve(current)}
        onReject={() => onReject(current)}
      />
      {others.length > 0 ? (
        <ul className="flex flex-col rounded-2xl border border-card-border bg-card px-4 py-2 text-card-foreground">
          {others.map((request, index) => (
            <li key={request.userId}>
              <PersonRowButton
                person={{
                  name: request.nickname,
                  fullName: request.fullName,
                  photoKey: request.photoKey,
                }}
                description={
                  index === 0
                    ? `Další na řadě · žádost z ${formatRequestDay(request.since)}`
                    : `Žádost z ${formatRequestDay(request.since)}`
                }
                label={`Zobrazit žádost: ${personLabel(request)}`}
                onSelect={() => queue.pick(request)}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
