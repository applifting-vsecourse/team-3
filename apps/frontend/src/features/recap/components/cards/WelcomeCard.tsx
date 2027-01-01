import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCluster } from "@/features/recap/components/RecapCluster"
import { RecapPhoto } from "@/features/recap/components/RecapPhoto"
import { otherActivities } from "@/features/recap/lib/recapScene"

/** Signed up during the month and nowhere yet: a welcome, not a joke about the couch. */
export function WelcomeCard({ next, onNext }: { next: Recap["next"]; onNext: () => void }) {
  // the first one's photo fills the very next card
  const activities = otherActivities(
    next.map(({ activity }) => activity),
    next[0]?.activity,
  )
  return (
    <RecapCard
      visual={
        <RecapCluster
          dots={activities.map((activity) => (
            <RecapPhoto
              key={activity.id}
              activity={activity}
              sizes="(min-width: 48rem) 300px, 75vw"
            />
          ))}
          ring={<span className="type-story-title">Ty</span>}
          ringClassName="border-8 border-hero"
        />
      }
      kicker="Vítej na HobbyHubu!"
      title="Tvůj první příběh teprve vzniká"
      line="Stačí jedna akce a příště tu bude tvůj měsíc v kostce."
      actions={
        <Button
          size="lg"
          className="h-12 text-base"
          onClick={onNext}
        >
          {next.length > 0 ? "Vybrat první akci" : "Jak začít"}
        </Button>
      }
    />
  )
}
