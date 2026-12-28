import { type ReactNode } from "react"

import type { ProfileRating } from "@/features/profile/api/profileSchemas"

import { HighlightedTitle } from "./HighlightedTitle"
import { ProfileSection } from "./ProfileSection"
import type { RatingGroup } from "./RatingList"
import { RatingList } from "./RatingList"

/**
 * „Nahlásit“ under a rating's comment about me (#67): `participant` is an organizer's rating of
 * me, `organizer` a participant's rating of my event.
 */
export type RenderRatingReport = (
  rating: ProfileRating,
  role: "participant" | "organizer",
) => ReactNode

/** Hodnocení: as a participant and as an organizer, each with its average and the latest few. */
export function RatingsSection({
  participant,
  organizer,
  renderReport,
}: {
  participant: RatingGroup
  organizer: RatingGroup
  renderReport?: RenderRatingReport
}) {
  return (
    <ProfileSection
      title={
        <HighlightedTitle
          before="Moje"
          keyword="hodnocení"
        />
      }
    >
      <div className="grid gap-8 md:grid-cols-2">
        <RatingList
          title="Jako účastník"
          // a deleted or blocked author is no link, the role names them (QA-A135)
          authorFallback="Organizátor"
          {...participant}
          renderReport={renderReport && ((rating) => renderReport(rating, "participant"))}
        />
        <RatingList
          title="Jako organizátor"
          authorFallback="Účastník"
          {...organizer}
          renderReport={renderReport && ((rating) => renderReport(rating, "organizer"))}
        />
      </div>
    </ProfileSection>
  )
}
