import { memo, useId } from "react"

import { PersonRow } from "@/components/PersonRow/PersonRow"
import { RatingStars } from "@/components/RatingStars/RatingStars"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

import { rowDescription, type ParticipantRow } from "@/features/events/lib/participantRatingsForm"

export const ParticipantItem = memo(function ParticipantItem({
  row,
  stars,
  error,
  commentError,
  onStars,
  onOpenComment,
  onComment,
}: {
  row: ParticipantRow
  stars: number
  /** The API's refusal about this participant: about their rating. */
  error: string | undefined
  /** About their own comment (too long): at the comment, as the common one has it. */
  commentError: string | undefined
  onStars: (id: string, stars: number) => void
  onOpenComment: (id: string, stars: number) => void
  onComment: (id: string, comment: string) => void
}) {
  const nameId = useId()
  const commentId = useId()
  const errorId = useId()
  const commentErrorId = useId()
  return (
    <li className="flex flex-col gap-1 border-b border-border py-3 last:border-b-0">
      <PersonRow
        name={row.name}
        userId={row.id}
        description={rowDescription(row)}
      />
      <span
        id={nameId}
        className="sr-only"
      >
        Hodnocení: {row.name}
      </span>
      {row.isDeleted || row.isLeftOut ? null : (
        <>
          <RatingStars
            value={stars}
            onChange={(value) => onStars(row.id, value)}
            aria-labelledby={nameId}
            aria-describedby={error ? errorId : undefined}
            aria-invalid={Boolean(error)}
          />
          {row.isCommentOpen ? (
            <div className="flex flex-col gap-2 pt-1">
              <Label htmlFor={commentId}>Vlastní komentář (nepovinné)</Label>
              <Textarea
                id={commentId}
                className="min-h-24"
                value={row.comment}
                aria-invalid={Boolean(commentError)}
                aria-describedby={commentError ? commentErrorId : undefined}
                onChange={(changeEvent) => onComment(row.id, changeEvent.target.value)}
              />
              {commentError ? (
                <p
                  id={commentErrorId}
                  className="text-sm text-destructive"
                >
                  {commentError}
                </p>
              ) : null}
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="h-11 w-fit"
              onClick={() => onOpenComment(row.id, stars)}
            >
              Přidat vlastní komentář
            </Button>
          )}
        </>
      )}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
    </li>
  )
})
