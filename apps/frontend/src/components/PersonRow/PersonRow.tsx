import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { cn } from "@/lib/utils"

type PersonRowProps = {
  /** What everyone sees: a person's nickname (#346), or a group's name. */
  name: string
  /**
   * #346: the person's first name and surname, when the API sends it to this viewer (they are
   * close); shown after the nickname, quieter. Null or left out for anyone else and for a group.
   */
  fullName?: string | null
  /** The person's profile photo, where the API sends it; the initials without one. */
  photoKey?: string | null
  /** Provided only when the name represents a user, never a group. */
  userId?: string
  /** A second line, e.g. „Skupina“. */
  description?: string
  /**
   * What the person wrote, shown whole in quotes under the description, e.g.
   * the message with a request (Figma D-03, D-07, #175).
   */
  quote?: string | null
  /**
   * Buttons, e.g. Zamítnout / Schválit (Figma: Person row, Request): in a wide row at its top
   * right, in the same place however long the text is; in a narrow one under the text.
   */
  actions?: ReactNode
  /** One small control at the row's right edge (Odebrat, „⋯“), level with the person. */
  endAction?: ReactNode
  className?: string
}

/**
 * A person or a group with an avatar — organizer, participant, member
 * (Figma: Person row, Member) or a request with its actions (Request).
 */
export function PersonRow({
  name,
  fullName,
  photoKey,
  userId,
  description,
  quote,
  actions,
  endAction,
  className,
}: PersonRowProps) {
  const hasMore = Boolean(actions) || Boolean(quote)
  const row = (
    // `relative`: the name link's hit area reaches over the avatar (below)
    <div
      className={cn(
        "relative flex min-w-0 gap-x-3",
        hasMore ? "items-start" : "items-center",
        actions ? "flex-wrap @lg:flex-nowrap" : className,
      )}
    >
      {/* decoration: the name says who it is */}
      <PersonAvatar
        name={name}
        photoKey={photoKey}
      />
      <div
        className={cn(
          "flex min-w-0 flex-col",
          hasMore && "gap-1",
          (Boolean(endAction) || Boolean(actions)) && "flex-1",
        )}
      >
        {userId ? (
          // one link per person (QA-08): the avatar leads to the profile too (#289), for a
          // mouse or a finger, through the name link's ::before laid over it — no second,
          // nameless link for a keyboard or a screen reader
          <Link
            className={cn(
              "truncate text-sm font-semibold underline underline-offset-4",
              "before:absolute before:left-0 before:size-10 before:rounded-full before:content-['']",
              hasMore ? "before:top-0" : "before:inset-y-0 before:my-auto",
            )}
            to={ROUTES.userProfile}
            params={{ userId }}
          >
            {name}
          </Link>
        ) : (
          <span className="truncate text-sm font-semibold">{name}</span>
        )}
        {fullName ? (
          <span className="truncate text-sm text-muted-foreground">{fullName}</span>
        ) : null}
        {description ? (
          <span
            className={cn(
              "text-sm text-muted-foreground",
              // the control takes part of the width: the line wraps rather than loses its end
              endAction ? "break-words" : "truncate",
            )}
          >
            {description}
          </span>
        ) : null}
        {quote ? (
          // their own words: kept as written, line breaks too, and never cut off
          <p className="text-sm break-words whitespace-pre-line">„{quote}“</p>
        ) : null}
      </div>
      {actions ? (
        // in a narrow row under the text, aligned with it (the avatar and the gap are 52 px)
        <div className="flex basis-full flex-wrap gap-2 pt-2 pl-13 @lg:shrink-0 @lg:basis-auto @lg:pt-0 @lg:pl-0">
          {actions}
        </div>
      ) : null}
      {endAction ? <div className="flex shrink-0">{endAction}</div> : null}
    </div>
  )
  return actions ? <div className={cn("@container min-w-0", className)}>{row}</div> : row
}
