import type { PublicProfile } from "@/features/users/api/publicProfile"

import { RatingSummaryLine } from "./RatingSummaryLine"

export function OrganizerRatings({ profile }: { profile: PublicProfile }) {
  return (
    <section
      className="flex flex-col gap-4"
      hidden={profile.organizerSummary.count === 0 && profile.eventSummary.count === 0}
      aria-labelledby="organizer-ratings"
    >
      <h2
        id="organizer-ratings"
        className="type-feature"
      >
        Jako <span className="highlight-keyword">organizátor</span>
      </h2>
      <dl className="flex flex-col gap-4">
        <div>
          <dt className="mb-1 text-sm text-muted-foreground">Hodnocení organizátora</dt>
          <dd>
            <RatingSummaryLine value={profile.organizerSummary} />
          </dd>
        </div>
        <div>
          <dt className="mb-1 text-sm text-muted-foreground">Hodnocení pořádaných akcí</dt>
          <dd>
            <RatingSummaryLine value={profile.eventSummary} />
          </dd>
        </div>
      </dl>
      <p className="text-sm text-muted-foreground">
        Hodnocení se vztahuje k osobně pořádaným akcím.
      </p>
    </section>
  )
}
