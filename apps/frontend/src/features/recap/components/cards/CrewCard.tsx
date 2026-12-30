import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCircles } from "@/features/recap/components/RecapCircles"
import { RecapFriend } from "@/features/recap/components/RecapFriend"
import { RecapStat } from "@/features/recap/components/RecapStat"
import { counted, PEOPLE, unitOf } from "@/features/recap/lib/recapCopy"

/** The people I met: friends by name in the dots, everyone else only as a number in the ring. */
export function CrewCard({ recap }: { recap: Recap }) {
  const { friends, others, newPeople } = recap.crew
  const nextEvent = recap.next[0]
  return (
    <RecapCard
      visual={
        <RecapCircles
          dots={friends.map(({ person, together }) => (
            <RecapFriend
              key={person.id}
              name={person.nickname}
              together={together}
            />
          ))}
          ring={
            others > 0 ? (
              <RecapStat
                value={`+${others}`}
                unit={unitOf(others, PEOPLE)}
              />
            ) : undefined
          }
        />
      }
      title="Tvoje parta"
      line={
        newPeople > 0
          ? `Z toho ${counted(newPeople, PEOPLE)} úplně poprvé.`
          : "Samé známé tváře. Ty se počítají nejvíc."
      }
      actions={
        <>
          {friends.length > 0 && nextEvent ? (
            <Button
              asChild
              size="lg"
              className="h-11"
            >
              <Link
                to={ROUTES.eventDetail}
                params={{ eventId: nextEvent.id }}
              >
                Vzít partu na další akci
              </Link>
            </Button>
          ) : null}
          {others > 0 ? (
            <Button
              asChild
              size="lg"
              variant={friends.length > 0 && nextEvent ? "outline" : "default"}
              className="h-11"
            >
              <Link to={ROUTES.partners}>Najdi parťáka</Link>
            </Button>
          ) : null}
        </>
      }
    />
  )
}
