import { useEffect, useId, useRef, type ReactNode } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Bell } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

import {
  notificationKeys,
  notificationListQueryOptions,
} from "@/features/notifications/api/notificationsQueryOptions"
import type {
  AppNotification,
  BellCounts,
  WaitingNotification,
} from "@/features/notifications/api/notificationsSchemas"
import { NotificationRow } from "@/features/notifications/components/NotificationRow"
import { WaitingActions } from "@/features/notifications/components/WaitingActions"
import { useOpenNotification } from "@/features/notifications/hooks/useOpenNotification"

type NotificationListProps = {
  viewerId: string
  /** After a click on one, before it leads on: the panel closes (C-07d). */
  onNavigate?: () => void
  /** The sections' headings: under the panel's h2 they are h3, under the page's h1 h2. */
  headingLevel?: 2 | 3
}

/**
 * The upozornění (#86, Figma C-07, C-07d, Upozornění/Řádek): newest first, the unread with a
 * dot and bold text (colour alone is not enough). Each is a link to its detail and opening it
 * marks it read. What still waits for the user goes first under „Čeká na tebe (N)“, the rest
 * under „Ostatní“ (N13, #596); with nothing waiting, one list without headings. Loading, empty
 * and error, as every list (DESIGN.md).
 */
export function NotificationList({
  viewerId,
  onNavigate,
  headingLevel = 3,
}: NotificationListProps) {
  const query = useQuery(notificationListQueryOptions(viewerId))
  const queryClient = useQueryClient()
  const unreadCount = query.data?.unreadCount
  const waitingUnreadCount = query.data?.waitingUnreadCount
  // the bell asks once a minute; the list's own counts are fresher, so the two agree (review #398)
  useEffect(() => {
    if (unreadCount !== undefined && waitingUnreadCount !== undefined) {
      queryClient.setQueryData<BellCounts>(notificationKeys.unreadCount(viewerId), {
        waiting: waitingUnreadCount,
        unread: unreadCount,
      })
    }
  }, [queryClient, viewerId, unreadCount, waitingUnreadCount])
  const { open, openAux } = useOpenNotification(onNavigate)
  // the panel and the page can both be in the DOM: the headings' ids must differ
  const headingId = useId()
  // a decided row leaves with its buttons, the last one with its section: the focus goes to
  // what stays, the whole list (review #318, #705)
  const listRef = useRef<HTMLDivElement>(null)
  const now = new Date()

  // named, so a screen reader says where the focus came back to after a decision
  const frame = (content: ReactNode) => (
    <div
      ref={listRef}
      tabIndex={-1}
      role="region"
      aria-label="Upozornění"
      className="flex flex-col rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {content}
    </div>
  )

  if (query.error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Upozornění se nepodařilo načíst</AlertTitle>
        <AlertDescription className="flex items-center justify-between gap-3">
          Zkontroluj připojení a zkus to znovu.
          <Button
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
          >
            Zkusit znovu
          </Button>
        </AlertDescription>
      </Alert>
    )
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
  const { items, waiting } = query.data
  if (items.length === 0 && waiting.length === 0) {
    return frame(
      <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
        <Bell
          className="size-8 text-muted-foreground"
          aria-hidden
        />
        <p className="text-lg font-semibold">Zatím tu nic není</p>
        <p className="max-w-75 text-sm text-muted-foreground">
          Až se u tvých akcí, skupin nebo přátel něco stane, dáme ti vědět.
        </p>
      </div>,
    )
  }

  const rows = (list: (AppNotification | WaitingNotification)[]) =>
    list.map((item) => (
      <NotificationRow
        key={item.id}
        item={item}
        now={now}
        onOpen={open}
        onOpenAux={openAux}
        actions={
          "decision" in item && item.decision ? (
            <WaitingActions
              id={item.id}
              decision={item.decision}
              fallbackFocusRef={listRef}
            />
          ) : null
        }
      />
    ))
  if (waiting.length === 0) return frame(<ul aria-label="Upozornění">{rows(items)}</ul>)

  const waitingIds = new Set(waiting.map((item) => item.id))
  const others = items.filter((item) => !waitingIds.has(item.id))
  const Heading = headingLevel === 2 ? "h2" : "h3"
  // on the page as „Starší upozornění“ under them; in the panel quieter, under its own heading
  const headingType = headingLevel === 2 ? "type-card-heading" : "text-sm font-semibold"
  return frame(
    <>
      <section aria-labelledby={`${headingId}-waiting`}>
        <Heading
          id={`${headingId}-waiting`}
          className={cn("pt-2 pb-1", headingType)}
        >
          Čeká na tebe ({waiting.length})
        </Heading>
        <ul aria-labelledby={`${headingId}-waiting`}>{rows(waiting)}</ul>
      </section>
      {others.length > 0 ? (
        <section aria-labelledby={`${headingId}-others`}>
          <Heading
            id={`${headingId}-others`}
            className={cn("pt-4 pb-1", headingType)}
          >
            Ostatní
          </Heading>
          <ul>{rows(others)}</ul>
        </section>
      ) : null}
    </>,
  )
}
