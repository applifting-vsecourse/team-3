import type { ReactNode } from "react"

import { RatingRow } from "@/components/RatingRow/RatingRow"

import type { PublicProfile } from "@/features/users/api/publicProfile"

import { RatingSummaryLine } from "./RatingSummaryLine"

type ParticipantRatingsProps = {
  profile: PublicProfile
  /** „Nahlásit“ under a rating's comment; the route decides. */
  renderRatingReport?: (rating: PublicProfile["participantRatings"][number]) => ReactNode
}

export function ParticipantRatings({ profile, renderRatingReport }: ParticipantRatingsProps) {
  return (
    <section
      className="flex min-w-0 flex-col gap-4"
      hidden={profile.participantSummary.count === 0}
      aria-labelledby="participant-ratings"
    >
      <h2
        id="participant-ratings"
        className="type-feature"
      >
        Jako <span className="highlight-keyword">účastník</span>
      </h2>
      <RatingSummaryLine value={profile.participantSummary} />
      {profile.participantRatings.length ? (
        <ul className="flex flex-col divide-y divide-border">
          {profile.participantRatings.map((rating) => (
            <RatingRow
              key={rating.id}
              rating={rating}
              authorFallback="Organizátor"
              report={renderRatingReport?.(rating)}
            />
          ))}
        </ul>
      ) : null}
      {profile.participantSummary.count > profile.participantRatings.length ? (
        <p className="text-sm text-muted-foreground">
          {/* the visited events hidden from this viewer hide the ratings too (QA-A165) */}
          {profile.pastEvents === null
            ? "Jednotlivá hodnocení vidí jen ti, komu profil ukazuje navštívené akce. Počítají se do průměru."
            : "Další hodnocení jsou z neveřejných akcí, počítají se jen do průměru."}
        </p>
      ) : null}
    </section>
  )
}
