import { Link } from "@tanstack/react-router"
import { Lock, Users } from "lucide-react"

import { ActivityTile } from "@/components/ActivityTile/ActivityTile"
import { CardTag } from "@/components/CardTag/CardTag"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { photoOf } from "@/lib/image"

import type { Group } from "@/features/groups/api/groupSchemas"
import { GROUP_TYPE_NAME, GROUP_TYPE_SHORT, groupFacts } from "@/features/groups/lib/formatGroup"

type GroupCardProps = {
  group: Group
  /** The type line; by default the type with the way in, or just the type once the viewer is in. */
  typeLabel?: string
  /** Instead of „Florbal · Praha 9 · 8 členů“, e.g. the requests to decide in Spravuju. */
  facts?: string
  /** My request waits: the badge „Čeká na schválení“ as on an event's card (Figma C-04, #304). */
  isRequestPending?: boolean
  /** A group I run opens its management (A-07m), any other its page. */
  linkTo?: "page" | "manage"
  /** h3 under a section heading („Spravuju (1)“), h2 straight in the list. */
  titleAs?: "h2" | "h3"
}

/**
 * The signed-in viewer in the group, from `viewerMembership` (QA-05): `admin`, `member`,
 * `pending`; null for a visitor, a non-member and a blocked user.
 */
function viewerInGroup(group: Group): "admin" | "member" | "pending" | null {
  const membership = group.viewerMembership
  if (!membership || membership.status === "blocked") return null
  if (membership.status === "pending") return "pending"
  return membership.role
}

/**
 * A group in the list (Figma: Group card/List, A-07, A-01d); the whole card is a link. It shows
 * its activity's photo (one per activity from the library); without one, the Activity tile.
 * A group the viewer is in says so — „Spravuješ“, „Jsi členem“, „Čeká na schválení“ — and keeps
 * only its type, never the call to join (QA-05).
 */
export function GroupCard({
  group,
  typeLabel,
  facts,
  isRequestPending = false,
  linkTo = "page",
  titleAs: Title = "h2",
}: GroupCardProps) {
  const viewer = isRequestPending ? "pending" : viewerInGroup(group)
  // no call to join where there is no way in (#606)
  const isTypeOnly = viewer !== null || group.recruitingPaused
  const type = typeLabel ?? (isTypeOnly ? GROUP_TYPE_NAME : GROUP_TYPE_SHORT)[group.type]
  const TypeIcon = group.type === "closed" ? Lock : Users
  // its own photo (#77), or the activity's
  const photo = photoOf(group)
  return (
    <Link
      to={linkTo === "manage" ? "/skupiny/$groupId/sprava" : "/skupiny/$groupId"}
      params={{ groupId: group.id }}
      className="flex h-full items-center gap-3.5 rounded-2xl border border-card-border bg-card p-3 text-card-foreground transition-colors outline-none hover:border-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      {photo ? (
        <img
          src={photo.src}
          srcSet={photo.srcSet}
          sizes="72px"
          alt=""
          loading="lazy"
          decoding="async"
          // the cards' colour grade (DESIGN.md › Event card)
          className="size-18 shrink-0 rounded-xl object-cover contrast-110 saturate-86"
        />
      ) : (
        <ActivityTile activity={group.activity} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Title className="truncate type-card-heading">{group.name}</Title>
        <p className="truncate text-sm text-muted-foreground">{facts ?? groupFacts(group)}</p>
        <div className="flex min-w-0 items-center gap-2">
          {viewer === "pending" ? <StatusBadge status={{ kind: "pending" }} /> : null}
          {viewer === "admin" || viewer === "member" ? (
            <CardTag
              kind={viewer}
              className="shrink-0"
            />
          ) : null}
          <p className="flex min-w-0 items-center gap-1.5 text-caption font-medium text-muted-foreground">
            <TypeIcon
              aria-hidden
              className="size-4 shrink-0"
            />
            <span className="truncate">{type}</span>
          </p>
        </div>
      </div>
    </Link>
  )
}
