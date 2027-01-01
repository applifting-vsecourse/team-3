import { useId, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { EmptyState } from "@/components/EmptyState/EmptyState"
import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

import { friendListsQueryOptions } from "@/features/friends/api/friendsQueryOptions"
import type { FriendLists } from "@/features/friends/api/friendsSchemas"
import { FriendRow } from "@/features/friends/components/FriendRows"
import { FriendsError } from "@/features/friends/components/FriendsError"
import { requestNames, requestsLabel } from "@/features/friends/lib/friends"

/** Friends before „Všichni přátelé“: three rows of two on a phone, two of three on desktop. */
const FRIENDS_SHOWN = 6
/** Avatars in the request row, overlapping (Figma B-05 · Přátelé). */
const REQUEST_AVATARS = 2

/**
 * „Lidé, které znám“, the tab Přátelé of Můj profil (N46, Figma B-05, B-05d · Přátelé): the ways
 * to new friends on top (`actions`: Pozvi kamaráda, Najdi parťáka), the requests waiting for me
 * as one row to /profil/pratele, where they are answered, then the friends without lines, two
 * or three side by side, the rest behind „Všichni přátelé (N)“.
 */
export function FriendsPreview({
  viewerId,
  actions,
}: {
  viewerId: string
  /** „Pozvi kamaráda“ and „Najdi parťáka“, from the invites and partners features. */
  actions?: ReactNode
}) {
  const query = useQuery(friendListsQueryOptions(viewerId))
  const headingId = useId()
  const lists = query.data
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col gap-4">
        <h2
          id={headingId}
          className="type-feature"
        >
          Lidé, které <span className="highlight-keyword">znám</span>
        </h2>
        {/* two halves on a phone, as in Figma; side by side from md */}
        {actions ? (
          <div className="grid grid-cols-2 gap-3 md:flex md:flex-wrap [&>*]:max-md:w-full">
            {actions}
          </div>
        ) : null}
      </div>
      {query.error ? (
        <FriendsError onRetry={() => void query.refetch()} />
      ) : !lists ? (
        <div
          role="status"
          aria-label="Načítám lidi, které znáš"
          className="flex flex-col gap-3"
        >
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : (
        <>
          <Requests lists={lists} />
          {lists.friends.length === 0 ? (
            // no button: the ways to new friends are right above
            <EmptyState title="Zatím tu nikoho nemáš">
              Přátele si přidáš na jejich profilu.
            </EmptyState>
          ) : (
            <Friends friends={lists.friends} />
          )}
        </>
      )}
    </section>
  )
}

/**
 * The requests waiting for me as one row (N46): who asks and how many, to the page where they
 * are answered. Only my own requests: the quiet link to them, as before.
 */
function Requests({ lists }: { lists: FriendLists }) {
  if (lists.incoming.length === 0) {
    return lists.outgoing.length > 0 ? (
      <Button
        asChild
        variant="ghost"
        className="-ml-3 w-fit"
      >
        <Link
          to={ROUTES.friends}
          search={{ tab: "zadosti" }}
        >
          Odeslané žádosti ({lists.outgoing.length})
        </Link>
      </Button>
    ) : null
  }
  const people = lists.incoming.map(({ person }) => person)
  return (
    <Link
      to={ROUTES.friends}
      search={{ tab: "zadosti" }}
      // a phone's row reaches the edge with the arrow there; on desktop the arrow follows the
      // text, not half a screen away from it (Verča 6. 12.)
      className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent md:w-fit md:max-w-md md:gap-6"
    >
      <span
        aria-hidden
        className="flex shrink-0 -space-x-3"
      >
        {people.slice(0, REQUEST_AVATARS).map((person) => (
          <PersonAvatar
            key={person.id}
            name={person.nickname}
            className="ring-2 ring-background"
          />
        ))}
      </span>
      <span className="flex min-w-0 flex-1 flex-col md:flex-none">
        <span className="text-sm font-semibold">{requestsLabel(people.length)}</span>
        <span className="truncate text-sm text-muted-foreground">
          {requestNames(people.map(({ nickname }) => nickname))}
        </span>
      </span>
      <ArrowRight
        aria-hidden
        className="size-5 shrink-0"
      />
    </Link>
  )
}

function Friends({ friends }: { friends: FriendLists["friends"] }) {
  const headingId = useId()
  const listId = useId()
  const [isExpanded, setIsExpanded] = useState(false)
  const shown = isExpanded ? friends : friends.slice(0, FRIENDS_SHOWN)
  return (
    <div
      role="group"
      aria-labelledby={headingId}
      className="flex flex-col gap-1"
    >
      <h3
        id={headingId}
        className="text-sm font-semibold"
      >
        Přátelé ({friends.length})
      </h3>
      {/* no lines between people (N46): the space separates them */}
      <ul
        id={listId}
        aria-label="Přátelé"
        className="grid grid-cols-2 gap-x-4 md:grid-cols-3 md:gap-x-6"
      >
        {shown.map((person) => (
          <FriendRow
            key={person.id}
            person={person}
          />
        ))}
      </ul>
      {/* a toggle, so the focus stays on it (as Zobrazit další under the ratings) */}
      {friends.length > FRIENDS_SHOWN ? (
        <Button
          variant="ghost"
          className="-ml-3 w-fit"
          aria-expanded={isExpanded}
          aria-controls={listId}
          onClick={() => setIsExpanded((isOpen) => !isOpen)}
        >
          {isExpanded ? "Zobrazit méně" : `Všichni přátelé (${friends.length})`}
          {isExpanded ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
        </Button>
      ) : null}
    </div>
  )
}
