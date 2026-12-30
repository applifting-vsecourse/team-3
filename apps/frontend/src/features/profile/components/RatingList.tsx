import { useId, useState, type ReactNode } from "react"

import { RatingRow } from "@/components/RatingRow/RatingRow"
import { Button } from "@/components/ui/button"
import { ratingSummaryLabel } from "@/lib/ratingSummary"

import type { ProfileRating, RatingSummary } from "@/features/profile/api/profileSchemas"

import { RatingListMore } from "./RatingListMore"

/** The latest few of a role's ratings, the rest on „Zobrazit další“ (#370). */
const PREVIEW_COUNT = 3

export type RatingGroup = { ratings: ProfileRating[]; summary: RatingSummary }

export function RatingList({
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
        <RatingListMore
          shown={ratings.length}
          total={summary.count}
        />
      ) : null}
    </section>
  )
}
