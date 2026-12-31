import { Lock, UsersRound } from "lucide-react"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapPhoto } from "@/features/recap/components/RecapPhoto"

/** An example for the next gathering. No group membership is inferred from attendance. */
export function RecapMembers({ recap }: { recap: Recap }) {
  const activity = recap.activities[0]?.activity
  return (
    <div
      aria-hidden
      className="relative grid w-[min(85%,39dvh)] max-w-xs place-items-center pb-4 md:max-w-[clamp(7rem,calc(100dvh-29rem),19rem)] [@media(orientation:portrait)_and_(max-height:42rem)]:w-[24dvh]"
    >
      <div className="grid aspect-square w-full place-items-center overflow-hidden rounded-full bg-hero text-on-hero">
        {activity ? (
          <RecapPhoto
            activity={activity}
            sizes="320px"
            isOnHero
          />
        ) : (
          <UsersRound
            className="size-1/2"
            strokeWidth={1.5}
          />
        )}
      </div>
      <div className="absolute bottom-0 flex items-center gap-2 rounded-full bg-hero px-5 py-3 font-bold whitespace-nowrap text-on-hero motion-safe:duration-500 motion-safe:animate-in motion-safe:slide-in-from-bottom-4">
        <Lock className="size-5 text-primary" />
        Jen pro členy
      </div>
    </div>
  )
}
