import type { QueueTarget } from "@/features/admin/api/reportQueueApi"
import { countLabel, dateLabel } from "@/features/admin/lib/directory"
import { eventContextLine } from "@/features/admin/lib/reportQueue"

import { PersonLink } from "./ReportedRating"

const OTHER_OPEN = [
  "další otevřené nahlášení",
  "další otevřená nahlášení",
  "dalších otevřených nahlášení",
] as const

export function ReportTargetContext({ target }: { target: QueueTarget }) {
  const { context, responsible } = target
  const others =
    target.otherOpen > 0 ? ` · ${countLabel(target.otherOpen, OTHER_OPEN)} u stejného člověka` : ""
  return (
    <>
      {context?.kind === "event" ? <p>{eventContextLine(context)}</p> : null}
      {context?.kind === "group" ? (
        <p>{countLabel(context.members, ["člen", "členové", "členů"])}</p>
      ) : null}
      {context?.kind === "user" ? <p>Účet od {dateLabel(context.since)}</p> : null}
      {responsible && responsible.role !== "self" && responsible.role !== "author" ? (
        <p>
          {responsible.role === "organizer" ? "Pořádá" : "Spravuje"}{" "}
          <PersonLink person={responsible} />
          {others}
        </p>
      ) : others ? (
        <p>{others.slice(3)}</p>
      ) : null}
    </>
  )
}
