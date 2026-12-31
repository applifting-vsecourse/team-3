import { Link } from "@tanstack/react-router"
import { UserPlus } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCluster } from "@/features/recap/components/RecapCluster"
import { recapBuddy } from "@/features/recap/lib/recapCards"
import { buddyKicker, buddyLine, buddyTitle } from "@/features/recap/lib/recapCopy"

/**
 * „S kým příště?“: one large photo of what I went to most (the scene's), over the title its
 * name and my own count, and where the person to go with next time is found. The crew's card is about who I met; this one about who I
 * haven't yet, so it names nobody and counts nobody but my own visits. After a period at home
 * there is no activity to start from: a ring of one more, and only why to look.
 */
export function BuddyCard({ recap, hasPhoto }: { recap: Recap; hasPhoto: boolean }) {
  const mine = recapBuddy(recap)
  return (
    <RecapCard
      visual={
        hasPhoto ? undefined : (
          <RecapCluster
            dots={[]}
            ring={
              <UserPlus
                aria-hidden
                className="size-1/2"
                strokeWidth={1.5}
              />
            }
            ringClassName="border-8 border-primary"
          />
        )
      }
      isOnPhoto={hasPhoto}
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
