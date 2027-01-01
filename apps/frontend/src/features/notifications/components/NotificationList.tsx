import { useEffect, useRef, useState } from "react"

import { EmptyState } from "@/components/EmptyState/EmptyState"
import { Skeleton } from "@/components/ui/skeleton"

import { NotificationSection } from "@/features/notifications/components/NotificationSection"
import { NotificationsFailed } from "@/features/notifications/components/NotificationsFailed"
import { OlderNotifications } from "@/features/notifications/components/OlderNotifications"
import { useNotificationList } from "@/features/notifications/hooks/useNotificationList"
import { groupByAge } from "@/features/notifications/lib/notifications"

type NotificationListProps = {
  viewerId: string
  /** After a click on one, before it leads on: the panel closes. */
  onNavigate?: () => void
  /** The sections' headings: under the panel's h2 they are h3, under the page's h1 h2. */
  headingLevel?: 2 | 3
  /** Only this many of the news, without the older ones: the bell's panel. */
  newest?: number
}

/**
 * The upozornění (#86, Figma C-07, C-07d): what still waits for the user first under „Čeká na
 * tebe (N)“, each on its own, then the rest by when it came (#794).
 */
export function NotificationList({
  viewerId,
  onNavigate,
  headingLevel = 3,
  newest,
}: NotificationListProps) {
  const { query, waiting, items } = useNotificationList(viewerId)
  const listRef = useRef<HTMLDivElement>(null)
  // „Ukázat starší“ moves down or leaves: the focus goes to the first row it brought
  const [firstShownId, setFirstShownId] = useState<string>()
  useEffect(() => {
    if (!firstShownId) return
    const rows = listRef.current?.querySelectorAll<HTMLElement>("[data-notification]") ?? []
    const row = Array.from(rows).find(({ dataset }) => dataset.notification === firstShownId)
    row?.querySelector<HTMLElement>(":scope > *")?.focus()
  }, [firstShownId])

  if (query.error && !query.data) {
    return <NotificationsFailed onRetry={() => void query.refetch()} />
  }
  if (!query.data) {
    return (
      <div
        className="flex flex-col gap-3 py-3"
        aria-busy="true"
        aria-label="Načítám upozornění"
      >
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  }
  if (items.length === 0 && waiting.length === 0) {
    return (
      <EmptyState title="Zatím tu nic není">
        Až se u tvých akcí, skupin nebo přátel něco stane, dáme ti vědět.
      </EmptyState>
    )
  }

  const showOlder = async () => {
    const { data, isError } = await query.fetchNextPage()
    if (isError || !data) return
    const added = data.pages.at(-1)
    const firstAdded = added?.items.at(0)
    if (firstAdded) setFirstShownId(firstAdded.id)
    else listRef.current?.focus()
    // something came meanwhile: a row it joined has moved up, out of the page just loaded
    if (added?.unreadCount !== data.pages[0]?.unreadCount) void query.refetch()
  }
  const now = new Date()
  const common = { headingLevel, now, onNavigate }
  const hasOlder = query.hasNextPage || query.data.pages.length > 1
  return (
    <div
      ref={listRef}
      tabIndex={-1}
      className="flex flex-col outline-none"
    >
      {waiting.length > 0 ? (
        <NotificationSection
          {...common}
          heading={`Čeká na tebe (${waiting.length})`}
          items={waiting}
          isWaiting
        />
      ) : null}
      {groupByAge(items.slice(0, newest), now).map((group) => (
        <NotificationSection
          key={group.heading}
          {...common}
          {...group}
        />
      ))}
      {newest === undefined && hasOlder ? (
        <OlderNotifications
          hasMore={query.hasNextPage}
          isLoading={query.isFetchingNextPage}
          hasFailed={query.isFetchNextPageError}
          onShow={() => void showOlder()}
        />
      ) : null}
    </div>
  )
}
