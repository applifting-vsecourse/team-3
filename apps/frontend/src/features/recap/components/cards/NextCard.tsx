import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { LogoMark } from "@/components/Logo/Logo"
import { Button } from "@/components/ui/button"

import type { RecapNext } from "@/features/recap/api/recapSchemas"
import { RecapCard } from "@/features/recap/components/RecapCard"
import { RecapDayPoster } from "@/features/recap/components/RecapDayPoster"
import { RecapTipRow } from "@/features/recap/components/RecapTipRow"
import { nextReason, tipLine } from "@/features/recap/lib/recapCopy"

/**
 * Where to go now, friends' events first: the first one large with „Jdu“ right here (from the
 * events feature), the others as rows to their detail.
 */
export function NextCard({
  events,
  hasPhoto,
  renderJoin,
}: {
  events: readonly RecapNext[]
  /** The scene has a photo; else the day of the first one stands there. */
  hasPhoto: boolean
  renderJoin: (event: RecapNext) => ReactNode
}) {
  const [first, ...others] = events
  if (!first) {
    return (
      <RecapCard
        visual={
          hasPhoto ? null : (
            <LogoMark
              isOnHero
              className="size-[min(18rem,40dvh)]"
            />
          )
        }
        isOnPhoto={hasPhoto}
        title="Teď je řada na tobě"
        line="Žádná další akce pro tebe zatím není. Založ ji a dej o ní vědět."
        actions={
          <Button
            asChild
            size="lg"
            className="h-12 text-base"
          >
            <Link to={ROUTES.newEvent}>Založit akci</Link>
          </Button>
        }
      />
    )
  }
  const reason = nextReason(first)
  return (
    <RecapCard
      visual={hasPhoto ? null : <RecapDayPoster tip={first} />}
      isOnPhoto={hasPhoto}
      title="Kam teď?"
    >
      <div className="flex flex-col gap-3">
        <Link
          to={ROUTES.eventDetail}
          params={{ eventId: first.id }}
          className="-my-2 flex min-h-11 items-center type-feature underline-offset-4 hover:underline"
        >
          {first.title}
        </Link>
        <p>
          {tipLine(first)}
          {reason ? <strong className="block font-semibold">{reason}</strong> : null}
        </p>
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {renderJoin(first)}
          <Button
            asChild
            size="lg"
            variant="ghost"
            className="h-12 text-base"
          >
            <Link to={ROUTES.events}>Všechny akce</Link>
          </Button>
        </div>
      </div>
      {others.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {others.map((event) => (
            <RecapTipRow
              key={event.id}
              tip={event}
              note={nextReason(event)}
              hasPhoto={
                events.find(({ activity }) => activity.id === event.activity.id)?.id === event.id
              }
            />
          ))}
        </ul>
      ) : null}
    </RecapCard>
  )
}
