import { EmptyState } from "@/components/EmptyState/EmptyState"

import type { FriendLists } from "@/features/friends/api/friendsSchemas"
import { FriendRequestRow } from "@/features/friends/components/FriendRows"
import { pendingRequestCount } from "@/features/friends/lib/friends"

import { FriendRequestSection } from "./FriendRequestSection"

export function FriendRequests({
  lists,
  onDecided,
}: {
  lists: FriendLists
  onDecided?: () => Promise<unknown>
}) {
  if (pendingRequestCount(lists) === 0) {
    return (
      <EmptyState title="Žádné žádosti o přátelství">
        Až tě někdo požádá o přátelství, uvidíš to tady.
      </EmptyState>
    )
  }
  return (
    <div className="flex flex-col gap-6">
      {lists.incoming.length > 0 ? (
        <FriendRequestSection title={`Příchozí (${lists.incoming.length})`}>
          {lists.incoming.map((request) => (
            <FriendRequestRow
              key={request.person.id}
              request={request}
              direction="incoming"
              onDecided={onDecided}
            />
          ))}
        </FriendRequestSection>
      ) : null}
      {lists.outgoing.length > 0 ? (
        <FriendRequestSection title={`Odeslané (${lists.outgoing.length})`}>
          {lists.outgoing.map((request) => (
            <FriendRequestRow
              key={request.person.id}
              request={request}
              direction="outgoing"
              onDecided={onDecided}
            />
          ))}
        </FriendRequestSection>
      ) : null}
    </div>
  )
}
