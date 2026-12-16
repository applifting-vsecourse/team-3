import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

import type { NextEvent } from "@/features/events/api/eventSchemas"
import { formatEventStart } from "@/features/events/lib/formatEvent"

type NextEventLineProps = {
  /** From the API (#548); null or missing when there is none — then nothing is shown. */
  nextEvent: NextEvent | null | undefined
  className?: string
}

/**
 * „Příště“ (#548, PO-15): after an event one went to, the next date of its group or organizer,
 * so the way back is one tap — on the past event's detail and its card in Moje › Proběhlé.
 * One line, no box: „Příště: So 7. 11. · 18:00 · Deskovky v Karlíně“. Nothing without one.
 */
export function NextEventLine({ nextEvent, className }: NextEventLineProps) {
  if (!nextEvent) return null
  return (
    <p className={className}>
      <span className="font-semibold text-foreground">Příště:</span>{" "}
      <time dateTime={nextEvent.startsAt.toISOString()}>
        {formatEventStart(nextEvent.startsAt)}
      </time>
      {" · "}
      <Link
        to={ROUTES.eventDetail}
        params={{ eventId: nextEvent.id }}
        // relative: above a card's stretched link, so it stays its own target (as „Ohodnotit“)
        className="relative font-medium text-foreground underline underline-offset-4"
      >
        {nextEvent.title}
      </Link>
    </p>
  )
}
