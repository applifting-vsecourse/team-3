import { Link } from "@tanstack/react-router"
import { UserPlus } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCluster } from "@/features/recap/components/RecapCluster"
import { RecapPhoto } from "@/features/recap/components/RecapPhoto"
import { recapBuddy } from "@/features/recap/lib/recapCards"
import { buddyKicker, buddyLine, buddyTitle } from "@/features/recap/lib/recapCopy"

/** Pair the activity with a second circle for the person still to find. */
export function BuddyCard({ recap }: { recap: Recap }) {
  const mine = recapBuddy(recap)
  return (
    <RecapCard
      visual={
        <RecapCluster
          dots={
            mine
              ? [
                  <RecapPhoto
                    key={mine.activity.id}
                    activity={mine.activity}
                    sizes="(min-width: 48rem) 320px, 85vw"
                  />,
                ]
              : []
          }
          ring={
            <UserPlus
              aria-hidden
              className="size-1/2"
              strokeWidth={1.5}
            />
          }
          ringClassName="border-8 border-background bg-hero text-on-hero"
        />
      }
      kicker={buddyKicker(recap.period, mine)}
      title={buddyTitle(mine)}
      line={buddyLine(mine)}
      actions={
        <Button
          asChild
          size="lg"
          className="h-12 text-base"
        >
          <Link to={ROUTES.partners}>Najít parťáka</Link>
        </Button>
      }
    />
  )
}
