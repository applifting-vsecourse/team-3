import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { inSentence } from "@/lib/inSentence"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapMissedTile } from "@/features/recap/components/RecapMissedTile"

/** Events I would have liked that took place without me, and the way to the next ones like them. */
export function MissedCard({ events }: { events: Recap["missed"]["events"] }) {
  const activity = events[0]?.activity
  return (
    <RecapCard
      visual={
        <ul className="grid w-full flex-1 auto-rows-fr grid-cols-2 gap-2">
          {events.map((event, index) => (
            <RecapMissedTile
              key={event.id}
              event={event}
              // three: the first across, the other two side by side
              isWide={index === 0 || events.length < 3}
              hasPhoto={
                events.findIndex((other) => other.activity.id === event.activity.id) === index
              }
            />
          ))}
        </ul>
      }
      title="Tohle ti uteklo"
      line="Konalo se to v okolí, jen bez tebe."
      actions={
        activity ? (
          <Button
            asChild
            size="lg"
            className="h-12 text-base"
          >
            <Link
              to={ROUTES.events}
              search={{ aktivita: activity.slug }}
            >
              {`Další ${inSentence(activity.name)}`}
            </Link>
          </Button>
        ) : null
      }
    />
  )
}
