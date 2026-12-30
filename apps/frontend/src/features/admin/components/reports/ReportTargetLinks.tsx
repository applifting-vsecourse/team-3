import { Link } from "@tanstack/react-router"
import { ExternalLink, UserRound } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { QueueTarget } from "@/features/admin/api/reportQueueApi"

/** „Detail akce“ and the profile of whom a block would hit (Figma S-01d). */
export function ReportTargetLinks({ target }: { target: QueueTarget }) {
  const eventId =
    target.targetType === "event" && target.targetLabel !== null
      ? target.targetId
      : target.rating?.event.id
  const profile = target.responsible
  const profileLabel =
    profile?.role === "organizer"
      ? "Profil organizátora"
      : profile?.role === "admin"
        ? "Profil správce"
        : profile?.role === "author"
          ? "Profil autora"
          : "Veřejný profil"
  return (
    <div className="flex flex-wrap gap-2">
      {eventId ? (
        <Button
          variant="outline"
          asChild
        >
          <Link
            to={ROUTES.eventDetail}
            params={{ eventId }}
          >
            <ExternalLink />
            Detail akce
          </Link>
        </Button>
      ) : null}
      {target.targetType === "group" && target.targetLabel !== null ? (
        <Button
          variant="outline"
          asChild
        >
          <Link
            to={ROUTES.groupDetail}
            params={{ groupId: target.targetId }}
          >
            <ExternalLink />
            Stránka skupiny
          </Link>
        </Button>
      ) : null}
      {profile ? (
        <Button
          variant="ghost"
          asChild
        >
          <Link
            to={ROUTES.userProfile}
            params={{ userId: profile.id }}
          >
            <UserRound />
            {profileLabel}
          </Link>
        </Button>
      ) : null}
    </div>
  )
}
