import type { EventDetail } from "@/features/events/api/eventSchemas"
import { ReportDialog } from "@/features/reports/components/ReportDialog"
import { canReportEvent, type ReportViewer } from "@/features/reports/lib/canReport"

type EventReportProps = { event: EventDetail; user: ReportViewer }

/** „Nahlásit akci“: not for the organizer nor who manages it, nor a visitor. */
export function EventReport({ event, user }: EventReportProps) {
  if (!canReportEvent(event, user)) return null
  return (
    <ReportDialog
      targetType="event"
      targetId={event.id}
      label="Nahlásit akci"
    />
  )
}
