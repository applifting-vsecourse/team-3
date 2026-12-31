import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { inSentence } from "@/lib/inSentence"

import type { Recap, RecapActivityCount } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapPhoto } from "@/features/recap/components/RecapPhoto"
import {
  activityKicker,
  firstTimesSentence,
  topActivitySentence,
} from "@/features/recap/lib/recapCopy"

/** What I did most, over its photo, then the others and what I tried for the first time. */
export function ActivityCard({
  activities,
  total,
  firstTimes,
}: {
  activities: readonly RecapActivityCount[]
  /** All the events of the period, so the count has something to stand against. */
  total: number
  firstTimes: Recap["firstTimes"]
}) {
  const [top, ...others] = activities
  if (!top) return null
  return (
    <RecapCard
      isOnPhoto
      kicker={activityKicker(activities)}
      title={
        top.count > 1 ? (
          <>
            <span className="block type-story-number">{`${top.count}×`}</span>{" "}
            <span className="mt-3 block">{top.activity.name}</span>
          </>
        ) : (
          top.activity.name
        )
      }
      line={
        <>
          {topActivitySentence(top.count, total)}{" "}
          {firstTimes.length > 0
            ? firstTimesSentence(firstTimes.map(({ name }) => inSentence(name)))
            : null}
        </>
      }
      actions={
        <Button
          asChild
          size="lg"
          className="h-12 text-base"
        >
          <Link
            to={ROUTES.events}
            search={{ aktivita: top.activity.slug }}
          >
            {`Další ${inSentence(top.activity.name)}`}
          </Link>
        </Button>
      }
    >
      {others.length > 0 ? (
        <ul className="grid grid-cols-3 gap-3">
          {others.map(({ activity, count }) => (
            <li
              key={activity.id}
              className="flex min-w-0 flex-col gap-1"
            >
              <RecapPhoto
                activity={activity}
                sizes="120px"
                className="h-[clamp(3rem,9dvh,5rem)] rounded-xl"
              />
              <span className="line-clamp-2 text-sm font-semibold wrap-break-word">{`${count}× ${inSentence(activity.name)}`}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </RecapCard>
  )
}
