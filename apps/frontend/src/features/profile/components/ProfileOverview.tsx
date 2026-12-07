import { useId, useState, type ReactNode } from "react"

import { RatingRow } from "@/components/RatingRow/RatingRow"
import { Button } from "@/components/ui/button"
import { ratingSummaryLabel } from "@/lib/ratingSummary"

import type { ProfileRating, RatingSummary } from "@/features/profile/api/profileSchemas"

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
          // a deleted or blocked author is no link, the role names them (QA-A135)
          authorFallback="Organizátor"
          {...participant}
          renderReport={renderReport && ((rating) => renderReport(rating, "participant"))}
        />
        <RatingList
          title="Jako organizátor"
          authorFallback="Účastník"
          {...organizer}
          renderReport={renderReport && ((rating) => renderReport(rating, "organizer"))}
        />
      </div>
    </ProfileSection>
  )
}

function RatingList({
  title,
  authorFallback,
  ratings,
  summary,
  renderReport,
}: RatingGroup & {
  title: string
  authorFallback: string
  renderReport?: (rating: ProfileRating) => ReactNode
}) {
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
            // the same row as on someone else's profile (Verča 5. 12., review #655)
            <RatingRow
              key={rating.id}
              rating={rating}
              // a deleted account keeps the name the account module promises (review #697)
              authorFallback={rating.isAuthorDeleted ? "Smazaný uživatel" : authorFallback}
              report={renderReport?.(rating)}
            />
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
