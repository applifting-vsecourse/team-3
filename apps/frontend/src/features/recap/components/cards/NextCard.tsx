import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { RecapNext } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapTipRow } from "@/features/recap/components/RecapTipRow"
import { nextReason } from "@/features/recap/lib/recapCopy"

/** Where to go now, friends' events first. „Jdu“ is right here (from the events feature). */
export function NextCard({
  events,
  renderJoin,
}: {
  events: readonly RecapNext[]
  renderJoin: (event: RecapNext) => ReactNode
}) {
  const isEmpty = events.length === 0
  const hasFriends = events.some(({ friends }) => friends.length > 0)
  return (
    <RecapCard
      title={isEmpty ? "Teď je řada na tobě" : "Kam teď?"}
      line={
        isEmpty
          ? "Žádná další akce pro tebe zatím není. Založ ji a dej o ní vědět."
          : hasFriends
            ? "Nahoře je to, kam jde někdo z tvých přátel."
            : "Nejbližší akce, kde je ještě místo."
      }
      actions={
        <Button
          asChild
          size="lg"
          variant={isEmpty ? "default" : "outline"}
          className="h-11"
        >
          {isEmpty ? (
            <Link to={ROUTES.newEvent}>Založit akci</Link>
          ) : (
            <Link to={ROUTES.events}>Všechny akce</Link>
          )}
        </Button>
      }
    >
      {isEmpty ? null : (
        <ul className="flex flex-col gap-2">
          {events.map((event) => (
            <RecapTipRow
              key={event.id}
              tip={event}
              note={nextReason(event)}
              action={renderJoin(event)}
            />
          ))}
        </ul>
      )}
    </RecapCard>
  )
}
