import { ROUTES } from "@/app/routes"
import { AttentionCard } from "@/components/AttentionCard/AttentionCard"
import { AttentionRow } from "@/components/AttentionCard/AttentionRow"

import { MANAGEMENT_ANCHORS } from "@/features/events/lib/manageEvent"

import type { AttentionRow as Attention } from "./attentionRows"
import { PromotionTip } from "./PromotionTip"

/** Where a row is decided: the event's detail at its anchor, the group's management. */
const linkOf = (row: Attention) =>
  row.kind === "event"
    ? { to: ROUTES.eventDetail, params: { eventId: row.id }, hash: row.anchor }
    : { to: "/skupiny/$groupId/sprava" as const, params: { groupId: row.id } }

/** A group is here only for its requests; an event without any is short of people. */
const kindOf = (row: Attention) =>
  row.kind === "group" || row.anchor === MANAGEMENT_ANCHORS.requests ? "requests" : "missing"

/**
 * One row per decision, followed by a non-interactive promotion tip when relevant.
 */
export function OrganizerAttention({
  rows,
  hasPromotionTip = false,
}: {
  rows: Attention[]
  hasPromotionTip?: boolean
}) {
  if (rows.length === 0 && !hasPromotionTip) return null
  return (
    <div className="flex flex-col gap-5">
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
      {hasPromotionTip ? <PromotionTip /> : null}
    </div>
  )
}
