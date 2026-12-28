import { type ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

import type { QueueTarget } from "@/features/admin/api/reportQueueApi"

// links stand above the chevron's reach over the row
const LINK = "relative z-10 font-semibold text-foreground underline underline-offset-4"

export function ReportTargetLink({
  target,
  children,
}: {
  target: QueueTarget
  children: ReactNode
}) {
  if (target.targetType === "event") {
    return (
      <Link
        to={ROUTES.eventDetail}
        params={{ eventId: target.targetId }}
        className={LINK}
      >
        {children}
      </Link>
    )
  }
  if (target.targetType === "group") {
    return (
      <Link
        to={ROUTES.groupDetail}
        params={{ groupId: target.targetId }}
        className={LINK}
      >
        {children}
      </Link>
    )
  }
  return (
    <Link
      to={ROUTES.userProfile}
      params={{ userId: target.targetId }}
      className={LINK}
    >
      {children}
    </Link>
  )
}
