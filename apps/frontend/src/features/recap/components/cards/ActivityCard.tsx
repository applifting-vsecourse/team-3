import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { inSentence } from "@/lib/inSentence"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { firstTimesSentence, topActivitySentence } from "@/features/recap/lib/recapCopy"

/** What I did most, over its photo, and what I tried for the first time. */
export function ActivityCard({
  top,
  total,
  firstTimes,
}: {
  top: NonNullable<Recap["topActivity"]>
  /** All the events of the period, so the count has something to stand against. */
  total: number
  firstTimes: Recap["firstTimes"]
}) {
  // more of what was new: that is where one doesn't know where to go yet
  const more = firstTimes[0] ?? top.activity
  return (
    <RecapCard
      photoSlug={top.activity.slug}
      title={`${top.activity.name} ×${top.count}`}
      line={
        firstTimes.length > 0
          ? firstTimesSentence(firstTimes.map(({ name }) => inSentence(name)))
          : topActivitySentence(top.count, total)
      }
      actions={
        <Button
          asChild
          size="lg"
          className="h-11"
        >
          <Link
            to={ROUTES.events}
            search={{ aktivita: more.slug }}
          >
            {`Další ${inSentence(more.name)} v okolí`}
          </Link>
        </Button>
      }
    />
  )
}
