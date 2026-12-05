import { useId, useState, type ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PersonRow } from "@/components/PersonRow/PersonRow"
import { StarsShown } from "@/components/RatingStars/StarsShown"
import { Button } from "@/components/ui/button"
import { ratingSummaryLabel } from "@/lib/ratingSummary"

import type { ProfileRating, RatingSummary } from "@/features/profile/api/profileSchemas"

const date = (value: Date) =>
  value.toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" })

/** A section of /profil (Figma B-05, B-05d): heading, content, how much is left out. */
export function ProfileSection({
  title,
  children,
  more,
}: {
  /** With one highlighted keyword (DESIGN.md › Type): `HighlightedTitle`. */
  title: ReactNode
  children: ReactNode
  more?: ReactNode
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4"
    >
      <h2
        id={headingId}
        className="type-feature"
      >
        {title}
      </h2>
      {children}
      {more}
    </section>
  )
}

/** A section heading with its one keyword highlighted: „Moje **hodnocení**“ (DESIGN.md › Type). */
export function HighlightedTitle({
  before,
  keyword,
  after,
}: {
  before?: string
  keyword: string
  after?: string
}) {
  return (
    <>
      {before ? `${before} ` : null}
      <span className="highlight-keyword">{keyword}</span>
      {after ? ` ${after}` : null}
    </>
  )
}

/** The latest few of a role's ratings, the rest on „Zobrazit další“ (#370). */
const PREVIEW_COUNT = 3

/** How much the API left out of a list: past its limit (PROFILE_OVERVIEW_TAKE), none are loaded. */
function More({ shown, total }: { shown: number; total: number }) {
  return shown && total > shown ? (
    <p className="text-sm text-muted-foreground">
      Zobrazeno {shown} z {total}
    </p>
  ) : null
}

type RatingGroup = { ratings: ProfileRating[]; summary: RatingSummary }

/**
 * „Nahlásit“ under a rating's comment about me (#67): `participant` is an organizer's rating of
 * me, `organizer` a participant's rating of my event.
 */
export type RenderRatingReport = (
  rating: ProfileRating,
  role: "participant" | "organizer",
) => ReactNode

/** Hodnocení: as a participant and as an organizer, each with its average and the latest few. */
export function RatingsSection({
  participant,
  organizer,
  renderReport,
}: {
  participant: RatingGroup
  organizer: RatingGroup
  renderReport?: RenderRatingReport
}) {
  return (
    <ProfileSection
      title={
        <HighlightedTitle
          before="Moje"
          keyword="hodnocení"
        />
      }
    >
      <div className="grid gap-8 md:grid-cols-2">
        <RatingList
          title="Jako účastník"
          {...participant}
          renderReport={renderReport && ((rating) => renderReport(rating, "participant"))}
        />
        <RatingList
          title="Jako organizátor"
          {...organizer}
          renderReport={renderReport && ((rating) => renderReport(rating, "organizer"))}
        />
      </div>
    </ProfileSection>
  )
}

function RatingList({
  title,
  ratings,
  summary,
  renderReport,
}: RatingGroup & { title: string; renderReport?: (rating: ProfileRating) => ReactNode }) {
  const headingId = useId()
  const listId = useId()
  const [isExpanded, setIsExpanded] = useState(false)
  const shown = isExpanded ? ratings : ratings.slice(0, PREVIEW_COUNT)
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <h3
          id={headingId}
          className="text-body font-semibold"
        >
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">{ratingSummaryLabel(summary)}</p>
      </div>
      {ratings.length ? (
        <ul
          id={listId}
          className="divide-y divide-border"
        >
          {shown.map((rating) => (
            // the same row as a rating on someone else's profile (PublicProfileView, Verča 5. 12.):
            // who rated, as a person you can open, then the stars with the date
            <li
              key={rating.id}
              className="flex flex-col gap-2 py-4 first:pt-0"
            >
              <PersonRow
                name={rating.author.nickname}
                fullName={rating.author.fullName}
                userId={rating.author.id}
              />
              <p className="flex items-center gap-2 text-sm">
                <StarsShown stars={rating.stars} />
                <span className="text-muted-foreground">{date(rating.createdAt)}</span>
              </p>
              {rating.comment ? (
                <p className="break-words whitespace-pre-line">{rating.comment}</p>
              ) : null}
              <Link
                to={ROUTES.eventDetail}
                params={{ eventId: rating.event.id }}
                className="w-fit text-sm underline underline-offset-4"
              >
                {rating.event.title}
              </Link>
              {renderReport?.(rating)}
            </li>
          ))}
        </ul>
      ) : null}
      {/* a toggle, so the focus stays on it; it promises only what it shows: the API sends
          the latest PROFILE_OVERVIEW_TAKE, the count says how many more there are (review #395) */}
      {ratings.length > PREVIEW_COUNT ? (
        <Button
          variant="outline"
          size="lg"
          className="w-fit px-4"
          aria-expanded={isExpanded}
          aria-controls={listId}
          onClick={() => setIsExpanded((isOpen) => !isOpen)}
        >
          {isExpanded ? "Zobrazit méně" : `Zobrazit další (${ratings.length - PREVIEW_COUNT})`}
        </Button>
      ) : null}
      {isExpanded || ratings.length <= PREVIEW_COUNT ? (
        <More
          shown={ratings.length}
          total={summary.count}
        />
      ) : null}
    </section>
  )
}
