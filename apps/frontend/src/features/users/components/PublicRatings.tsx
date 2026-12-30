import type { ReactNode } from "react"

import type { PublicProfile } from "@/features/users/api/publicProfile"

import { OrganizerRatings } from "./OrganizerRatings"
import { ParticipantRatings } from "./ParticipantRatings"

type PublicRatingsProps = {
  profile: PublicProfile
  /** „Nahlásit“ under a rating's comment; the route decides. */
  renderRatingReport?: (rating: PublicProfile["participantRatings"][number]) => ReactNode
}

/** „Hodnocení“: as a participant and as an organizer. */
export function PublicRatings({ profile, renderRatingReport }: PublicRatingsProps) {
  const hasNoRatings =
    profile.participantSummary.count === 0 &&
    profile.organizerSummary.count === 0 &&
    profile.eventSummary.count === 0

  return (
    <>
      {/* nothing to show yet: one line, as the band said it before (#528) */}
      {hasNoRatings ? <p className="text-muted-foreground">Zatím bez hodnocení.</p> : null}
      <div
        className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:gap-16"
        hidden={hasNoRatings}
      >
        <ParticipantRatings
          profile={profile}
          renderRatingReport={renderRatingReport}
        />
        <OrganizerRatings profile={profile} />
      </div>
    </>
  )
}
