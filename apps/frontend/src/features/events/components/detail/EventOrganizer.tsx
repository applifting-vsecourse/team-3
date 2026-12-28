import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { PersonRow } from "@/components/PersonRow/PersonRow"

import type { EventDetail } from "@/features/events/api/eventSchemas"

/**
 * Figma: „Pořádá“ and a Person row ending with a hairline, as „Spravuje“ on
 * a group. A group's event (A-05g, B-055) has the group's card, linking to
 * its page, and under it who runs the group.
 */
export function EventOrganizer({ event, group }: { event: EventDetail; group?: ReactNode }) {
  if (event.group) {
    return (
      <section
        aria-labelledby="event-organizer"
        className="flex flex-col gap-2"
      >
        <h2
          id="event-organizer"
          className="text-caption font-medium text-muted-foreground"
        >
          Pořádá
        </h2>
        {group ?? (
          // until the group loads (or if it doesn't), its name still leads to it
          <Link
            to="/skupiny/$groupId"
            params={{ groupId: event.group.id }}
            className="rounded-2xl border border-card-border bg-card p-3 font-semibold text-card-foreground hover:border-foreground"
          >
            {event.group.name}
          </Link>
        )}
      </section>
    )
  }
  return (
    <section
      aria-labelledby="event-organizer"
      className="flex flex-col gap-1"
    >
      <h2
        id="event-organizer"
        className="text-caption font-medium text-muted-foreground"
      >
        Pořádá
      </h2>
      {/* N39: no line under the person (Figma Person row) */}
      <div className="py-3">
        {/* „Pořádá“ above already names the role, and every organizer has a
            verified e-mail (VerifiedUserGuard), so the second line says only
            what the viewer can't tell otherwise: who decides on a request.
            A verb, not „Organizátor“, so it fits any name (DESIGN.md › Copy).
            Figma's „Organizátor · ★ 4,5 (6 hodnocení)“ comes with the ratings (#66). */}
        <PersonRow
          name={event.organizer.nickname}
          fullName={event.organizer.fullName}
          userId={event.organizer.id}
          description={event.approvalMode === "approval" ? "Schvaluje žádosti o účast" : undefined}
        />
      </div>
    </section>
  )
}
