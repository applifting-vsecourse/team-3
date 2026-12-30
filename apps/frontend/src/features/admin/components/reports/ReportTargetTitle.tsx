import { StatusBadge } from "@/components/StatusBadge/StatusBadge"

import type { QueueTarget } from "@/features/admin/api/reportQueueApi"
import { TYPE_LABELS } from "@/features/admin/lib/reportQueue"

import { ReportTargetLink } from "./ReportTargetLink"

/**
 * The target, one click from where to act (PO 1. 12.: „aby se to všechno propojilo“): the event's
 * detail, the group's page, the user's profile, a rating by its author. A blocked user's profile
 * is „nenalezeno“ (review #545): the name with its state, no link. Gone: a line.
 */
export function ReportTargetTitle({ target }: { target: QueueTarget }) {
  const label = target.targetLabel
  if (target.rating) {
    return <span className="font-semibold">Hodnocení · {target.rating.author.name}</span>
  }
  if (label === null) {
    return (
      <span className="font-semibold text-muted-foreground">
        {target.targetType === "user"
          ? "Účet je zrušený"
          : target.targetType === "event" || target.targetType === "group"
            ? `${TYPE_LABELS[target.targetType]} už neexistuje`
            : "Hodnocení už neexistuje"}
      </span>
    )
  }
  const state =
    target.targetState === "blocked"
      ? "Zablokováno"
      : target.targetState === "deactivated"
        ? target.targetType === "group"
          ? "Neaktivní"
          : "Deaktivovaná"
        : null
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      {target.targetState === "blocked" ? (
        <span className="font-semibold">{label}</span>
      ) : (
        <ReportTargetLink target={target}>{label}</ReportTargetLink>
      )}
      {state ? <StatusBadge status={{ kind: "moderation", label: state, tone: "dark" }} /> : null}
    </span>
  )
}
