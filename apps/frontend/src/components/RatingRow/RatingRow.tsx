import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PersonRow } from "@/components/PersonRow/PersonRow"
import { StarsShown } from "@/components/RatingStars/StarsShown"

const date = (value: Date) =>
  value.toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" })

export type RatingRowRating = {
  id: string
  stars: number
  comment: string | null
  createdAt: Date
  /** Null where the API leaves the author out; `authorFallback` then names the role. */
  author: { id: string; nickname: string; fullName?: string | null } | null
  event: { id: string; title: string }
}

/**
 * One rating in a list, the same on my profile and on someone else's (#654, review #655): who
 * rated, as a person you can open, then the stars with the date, the comment, the event, and
 * „Nahlásit“ where the route puts it in. An `<li>`: the list around it is the caller's.
 */
export function RatingRow({
  rating,
  authorFallback,
  report,
}: {
  rating: RatingRowRating
  authorFallback?: string
  report?: ReactNode
}) {
  return (
    <li className="flex flex-col gap-2 py-4 first:pt-0">
      {rating.author ? (
        <PersonRow
          name={rating.author.nickname}
          fullName={rating.author.fullName}
          userId={rating.author.id}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{authorFallback}</p>
      )}
      <p className="flex items-center gap-2 text-sm">
        <StarsShown stars={rating.stars} />
        <span className="text-muted-foreground">{date(rating.createdAt)}</span>
      </p>
      {rating.comment ? <p className="break-words whitespace-pre-line">{rating.comment}</p> : null}
      <Link
        to={ROUTES.eventDetail}
        params={{ eventId: rating.event.id }}
        className="w-fit text-sm underline underline-offset-4"
      >
        {rating.event.title}
      </Link>
      {report}
    </li>
  )
}
