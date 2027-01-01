import { ArrowUp, Users } from "lucide-react"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapPhoto } from "@/features/recap/components/RecapPhoto"

/** A sample listing, using an activity from this period rather than an invented event. */
export function RecapTopListing({ recap }: { recap: Recap }) {
  const activity = recap.activities.find(
    ({ activity }) => activity.slug !== recap.activities[0]?.activity.slug,
  )?.activity
  return (
    <div
      aria-hidden
      className="relative w-5/6 max-w-xs py-6 [@media(orientation:portrait)_and_(max-height:42rem)]:py-3"
    >
      <div className="absolute inset-x-8 bottom-0 h-1/2 rounded-3xl bg-on-hero/15" />
      <div className="absolute inset-x-4 bottom-3 h-1/2 rounded-3xl bg-on-hero/30" />
      <div className="relative overflow-hidden rounded-3xl bg-background text-foreground motion-safe:duration-700 motion-safe:animate-in motion-safe:slide-in-from-bottom-10">
        {activity ? (
          <RecapPhoto
            activity={activity}
            sizes="320px"
            className="h-[clamp(4rem,22dvh,13rem)] [@media(orientation:portrait)_and_(max-height:42rem)]:h-[13dvh]"
          />
        ) : (
          <div className="grid h-[clamp(4rem,20dvh,13rem)] place-items-center bg-secondary text-secondary-foreground [@media(orientation:portrait)_and_(max-height:42rem)]:h-[13dvh]">
            <Users className="size-12" />
          </div>
        )}
        <div className="flex items-center justify-between gap-2 p-4 [@media(orientation:portrait)_and_(max-height:42rem)]:py-2">
          <span className="truncate type-card-heading">{activity?.name ?? "Tvoje akce"}</span>
          <span className="flex shrink-0 items-center gap-1 rounded-full border border-primary-edge bg-primary px-3 py-2 text-sm font-bold text-primary-foreground">
            <ArrowUp className="size-4" />
            Top
          </span>
        </div>
      </div>
    </div>
  )
}
