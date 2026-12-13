import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

import type { QueuePerson, RatingWords, ReportedRating } from "@/features/admin/api/reportQueueApi"

const LINK = "underline underline-offset-4"

/** A person's profile, or just the name once it is „nenalezeno“ (blocked or deleted). */
export function PersonLink({ person }: { person: QueuePerson }) {
  return person.isGone ? (
    <>{person.name}</>
  ) : (
    <Link
      to={ROUTES.userProfile}
      params={{ userId: person.id }}
      className={LINK}
    >
      {person.name}
    </Link>
  )
}

function EventLink({ event }: { event: { id: string; title: string } }) {
  return (
    <Link
      to={ROUTES.eventDetail}
      params={{ eventId: event.id }}
      className={LINK}
    >
      {event.title}
    </Link>
  )
}

const stars = (words: RatingWords): string =>
  words.organizerStars === null
    ? `★ ${words.stars}`
    : `akce ★ ${words.stars} · organizátor ★ ${words.organizerStars}`

/** Stars and the author's words, whole: what the superadmin decides about. */
function Words({ label, words }: { label?: string; words: RatingWords }) {
  return (
    <p className="text-sm break-words whitespace-pre-line">
      {label ? <span className="text-muted-foreground">{label} </span> : null}
      {stars(words)}
      {words.comment ? ` „${words.comment}“` : " · bez komentáře"}
    </p>
  )
}

const isSame = (a: RatingWords, b: RatingWords): boolean =>
  a.stars === b.stars && a.organizerStars === b.organizerStars && a.comment === b.comment

/**
 * A reported rating (#67): about whom — the participant's profile when the rating is on it (a
 * public event), or the event — then who wrote it and the text itself, so the decision needs no
 * second page. The author may edit it for 14 days: when it changed since, „Nahlášeno:“ is what
 * was reported and „Teď:“ what it says now; a deleted one keeps what was reported.
 */
export function ReportedRatingText({
  rating,
  reported,
}: {
  rating: ReportedRating | null
  /** The first report's snapshot: what was reported. */
  reported: RatingWords | null
}) {
  if (!rating) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold">Hodnocení už neexistuje</p>
        {reported ? (
          <Words
            label="Nahlášeno:"
            words={reported}
          />
        ) : null}
      </div>
    )
  }
  const hasChanged = reported !== null && !isSame(reported, rating)
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm">
        {rating.participant ? (
          <>
            Hodnocení účastníka{" "}
            {rating.isOnPublicProfile ? (
              <PersonLink person={rating.participant} />
            ) : (
              // a members-only or private event's rating isn't on the profile (review #605)
              rating.participant.name
            )}{" "}
            na akci <EventLink event={rating.event} />
          </>
        ) : (
          <>
            Hodnocení akce <EventLink event={rating.event} />
          </>
        )}{" "}
        od <PersonLink person={rating.author} />
      </p>
      {hasChanged ? (
        <>
          <Words
            label="Nahlášeno:"
            words={reported}
          />
          <Words
            label="Teď:"
            words={rating}
          />
        </>
      ) : (
        <Words words={rating} />
      )}
    </div>
  )
}
