import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { Recap } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapCluster } from "@/features/recap/components/RecapCluster"
import { RecapFriend } from "@/features/recap/components/RecapFriend"
import { counted, PEOPLE, unitOf } from "@/features/recap/lib/recapCopy"

/** The people I met: friends by name in the dots, everyone else only as a number in the ring. */
export function CrewCard({ recap, onNext }: { recap: Recap; onNext: () => void }) {
  const { friends, others, newPeople } = recap.crew
  const hasFriends = friends.length > 0
  return (
    <RecapCard
      visual={
        <RecapCluster
          dots={friends.map(({ person, together }) => (
            <RecapFriend
              key={person.id}
              name={person.nickname}
              together={together}
            />
          ))}
          ring={
            others > 0 ? (
              <>
                <span
                  className={
                    hasFriends
                      ? "font-heading text-[clamp(2rem,6dvh,3rem)] leading-none font-extrabold"
                      : "type-story-number"
                  }
                >
                  {hasFriends ? `+${others}` : others}
                </span>
                <span className={hasFriends ? "font-semibold" : "mt-3 type-story-title"}>
                  {unitOf(others, PEOPLE)}
                </span>
              </>
            ) : undefined
          }
          ringClassName="border-8 border-hero bg-primary text-primary-foreground"
        />
      }
      title={hasFriends ? "Tvoje parta" : "Lidi, se kterými to žilo"}
      line={
        newPeople > 0
          ? `Poprvé s tebou: ${counted(newPeople, PEOPLE)}.`
          : "Samé známé tváře. Ty se počítají nejvíc."
      }
      actions={
        hasFriends && recap.next.length > 0 ? (
          <Button
            size="lg"
            className="h-12 text-base"
            onClick={onNext}
          >
            Vybrat, kam příště
          </Button>
        ) : (
          <Button
            asChild
            size="lg"
            className="h-12 text-base"
          >
            {hasFriends ? (
              <Link to={ROUTES.newEvent}>Založit akci</Link>
            ) : (
              <Link to={ROUTES.partners}>Najít parťáka</Link>
            )}
          </Button>
        )
      }
    />
  )
}
