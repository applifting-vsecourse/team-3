import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { inSentence } from "@/lib/inSentence"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapTipRow } from "@/features/recap/components/RecapTipRow"
import { counted, PEOPLE } from "@/features/recap/lib/recapCopy"

/** Events I would have liked that took place without me, and the way to the next ones like them. */
export function MissedCard({ events }: { events: Recap["missed"]["events"] }) {
  const activity = events[0]?.activity
  return (
    <RecapCard
      title="Tohle ti uteklo"
      line="Konalo se to v okolí a sedí to k tomu, co tě baví."
      actions={
        activity ? (
          <Button
            asChild
            size="lg"
            className="h-11"
          >
            <Link
              to={ROUTES.events}
              search={{ aktivita: activity.slug }}
            >
              {`Další akce: ${inSentence(activity.name)}`}
            </Link>
          </Button>
        ) : null
      }
    >
      <ul className="flex flex-col gap-2">
        {events.map((event) => (
          <RecapTipRow
            key={event.id}
            tip={event}
            note={counted(event.people, PEOPLE)}
          />
        ))}
      </ul>
    </RecapCard>
  )
}
