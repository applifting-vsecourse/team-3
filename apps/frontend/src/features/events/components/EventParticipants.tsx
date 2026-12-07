import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { occupancyCount, offAppExtra, offAppOnlyClause, takenCount } from "@/lib/occupancy"
import { personLabel, type Person } from "@/lib/person"

import type { EventDetail } from "@/features/events/api/eventSchemas"

type EventParticipantsProps = {
  approvedCount: number
  /** People going outside the app (#556): in the count, and „+5 mimo aplikaci“ after the names. */
  offAppCount: number
  /** „Kdo jde · 4 z 5“ — everyone who goes of the maximum, as everywhere else (#189). */
  maxParticipants: number | null
  /** Who gets them is the backend's `canSeeParticipants`; without them only the count shows. */
  participants: EventDetail["participants"]
  /** The viewer's request waits: the names come once the organizer approves it (Figma A-05). */
  isWaitingForApproval?: boolean
  /** The signed-in viewer: first, as „Ty“, with the avatar-self fill (Figma A-05c). */
  viewerId?: string | null
  /** Over (or cancelled): nobody can join any more, so no promise of the names (#370). */
  isClosed?: boolean
  /** Full: nobody can sign up any more, so the names are for those in, not a promise (#528). */
  isFull?: boolean
  /** Over: who came, in the past tense, without the maximum nobody can fill any more (QA-13). */
  isOver?: boolean
  /**
   * Over below its minimum, „Nekonalo se“: nobody „was“ there (QA-A036), so „Přihlášení“ —
   * who had signed up — and the names for them. A cancelled event keeps „Kdo jde“ (review #269).
   */
  isNotHeld?: boolean
}

/**
 * Who is coming (B-026). Someone taking part sees the group (Figma A-05c › Parta): the
 * avatars, the viewer first as „Ty“, and the names in one line under them. Otherwise the
 * count and when the names show (A-05, A-05d; the backend's `canSeeParticipants`).
 */
export function EventParticipants({
  approvedCount,
  offAppCount,
  maxParticipants,
  participants,
  isWaitingForApproval = false,
  viewerId,
  isClosed = false,
  isFull = false,
  isOver = false,
  isNotHeld = false,
}: EventParticipantsProps) {
  const people = participants
    ? [
        ...participants.filter((person) => person.id === viewerId),
        ...participants.filter((person) => person.id !== viewerId),
      ]
    : null
  // #346: the nickname, with the full name when the viewer is close to the person
  const nameOf = (person: Person) => (person.id === viewerId ? "Ty" : personLabel(person))
  // why the count is more than the names (#556): they have none to show
  const extra = offAppExtra(offAppCount)
  // nobody from the app yet: a whole clause, not „+5“ mid-sentence (review #566)
  const offAppOnly = offAppOnlyClause(offAppCount, isClosed)

  return (
    <section className="flex flex-col gap-2">
      {/* Figma A-05 has „Přihlášení (4)“, which on a page with „Přihlásit se“
          reads as signing in; „Kdo jde“ matches the viewer's „Jdu“ */}
      <h2 className="type-card-heading">
        {isNotHeld
          ? `Přihlášení · ${takenCount({ approvedCount, offAppCount })}`
          : isOver
            ? `Kdo byl · ${takenCount({ approvedCount, offAppCount })}`
            : `Kdo jde · ${occupancyCount({ approvedCount, offAppCount, maxParticipants })}`}
      </h2>
      {/* nobody yet, whoever looks: no names to promise (review #269) */}
      {approvedCount === 0 ? (
        <p className="text-sm text-muted-foreground">
          {offAppOnly
            ? // only the organizer's people so far (#556): nobody from the app to name
              `Z aplikace ${isClosed ? "nikdo nebyl" : "zatím nikdo nejde"}, ${offAppOnly}.`
            : isClosed
              ? "Nikdo se nepřihlásil."
              : "Zatím se nikdo nepřihlásil."}
        </p>
      ) : !people ? (
        // Figma A-05d adds „Do minima chybí jeden.“; the bar and the band already say it.
        // Over or cancelled, nobody can join any more: no promise of the names (#370)
        <p className="text-sm text-muted-foreground">
          {isNotHeld
            ? "Jména vidí ti, kdo se přihlásili."
            : isClosed
              ? "Jména vidí ti, kdo byli na akci."
              : isWaitingForApproval
                ? "Jména uvidíš, až tě organizátor schválí."
                : isFull
                  ? "Jména vidí ti, kdo jdou."
                  : "Jména uvidíš, až se na akci přihlásíš."}
        </p>
      ) : (
        <>
          <ul className="flex flex-wrap gap-2">
            {people.map((person) => (
              <li key={person.id}>
                {/* the avatar opens their public profile (#179) */}
                <Link
                  className="flex rounded-full"
                  to={ROUTES.userProfile}
                  params={{ userId: person.id }}
                >
                  <PersonAvatar
                    name={person.nickname}
                    isSelf={person.id === viewerId}
                  />
                  <span className="sr-only">{nameOf(person)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {/* the list above already reads the names out */}
          <p
            aria-hidden
            className="text-sm text-muted-foreground"
          >
            {people.map(nameOf).join(", ")}
          </p>
          {extra ? <p className="text-sm text-muted-foreground">{extra}</p> : null}
        </>
      )}
    </section>
  )
}
