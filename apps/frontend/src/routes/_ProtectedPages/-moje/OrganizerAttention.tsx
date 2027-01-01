import { ROUTES } from "@/app/routes"
import { AttentionCard } from "@/components/AttentionCard/AttentionCard"
import { AttentionRow } from "@/components/AttentionCard/AttentionRow"

import type { MyEvent } from "@/features/events/api/eventSchemas"
import { MANAGEMENT_ANCHORS } from "@/features/events/lib/manageEvent"

import type { AttentionRow as Attention } from "./attentionRows"
import { ShareOffer } from "./ShareOffer"

/** Where a row is decided: the event's detail at its anchor, the group's management. */
const linkOf = (row: Attention) =>
  row.kind === "event"
    ? { to: ROUTES.eventDetail, params: { eventId: row.id }, hash: row.anchor }
    : { to: "/skupiny/$groupId/sprava" as const, params: { groupId: row.id } }

/** A group is here only for its requests; an event without any is short of people. */
const kindOf = (row: Attention) =>
  row.kind === "group" || row.anchor === MANAGEMENT_ANCHORS.requests ? "requests" : "missing"

/**
 * „Vyžaduje pozornost“ on Pořádám: every reason to act — requests, an event short of its
 * minimum within 48 h, requests to join a group I run. Each row is one link to where it is
 * decided: the event's detail at its requests or its management, the group's management.
 * An event short of people soon comes first as its own offer card, with sharing and topping.
 * Nothing to do: nothing rendered.
 */
export function OrganizerAttention({
  rows,
  toShare = [],
  viewerId = "",
  isPremiumEnabled,
}: {
  rows: Attention[]
  toShare?: MyEvent[]
  viewerId?: string
  /** For tests; the app reads VITE_PREMIUM_ENABLED. */
  isPremiumEnabled?: boolean
}) {
  if (rows.length === 0 && toShare.length === 0) return null
  return (
    <div className="flex flex-col gap-3">
      {toShare.map((event) => (
        <ShareOffer
          key={event.id}
          event={event}
          viewerId={viewerId}
          isEnabled={isPremiumEnabled}
        />
      ))}
      {rows.length > 0 ? (
        <AttentionCard>
          {rows.map((row) => (
            <AttentionRow
              key={`${row.kind}-${row.id}`}
              kind={kindOf(row)}
              title={row.title}
              reason={row.reason}
              link={linkOf(row)}
            />
          ))}
        </AttentionCard>
      ) : null}
    </div>
  )
}
