import { useState } from "react"
import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

import {
  notificationHistoryQueryOptions,
  notificationListQueryOptions,
} from "@/features/notifications/api/notificationsQueryOptions"
import { NotificationRow } from "@/features/notifications/components/NotificationRow"
import { useOpenNotification } from "@/features/notifications/hooks/useOpenNotification"

/** Figma C-07 under the button, C-07h under the heading (#399, cleanup #633) */
const RETENTION = "Po 90 dnech se smažou."

/**
 * „Starší upozornění“ (#596): under the newest 50, on /upozorneni only (the bell's panel is for
 * what is new). Nothing until there is something older; then one button, and the history comes
 * 50 at a time, each page after the last one shown.
 */
export function NotificationHistory({ viewerId }: { viewerId: string }) {
  const list = useQuery(notificationListQueryOptions(viewerId)).data
  const firstBefore = list?.hasMore ? list.items.at(-1)?.id : undefined
  const waitingIds = new Set(list?.waiting.map((item) => item.id))
  const [isOpen, setIsOpen] = useState(false)
  const history = useInfiniteQuery({
    ...notificationHistoryQueryOptions(viewerId, firstBefore ?? ""),
    enabled: isOpen && firstBefore !== undefined,
  })
  const { open, openAux } = useOpenNotification()

  if (firstBefore === undefined) return null
  if (!isOpen) {
    return (
      <div className="mt-4 flex flex-col items-start gap-1">
        <Button
          variant="outline"
          onClick={() => setIsOpen(true)}
        >
          Starší upozornění
        </Button>
        <p className="text-caption text-muted-foreground">{RETENTION}</p>
      </div>
    )
  }
  if (history.error && !history.data) {
    return (
      <Alert
        variant="destructive"
        className="mt-4"
      >
        <AlertTitle>Starší upozornění se nepodařilo načíst</AlertTitle>
        <AlertDescription className="flex items-center justify-between gap-3">
          Zkontroluj připojení a zkus to znovu.
          <Button
            variant="outline"
            size="sm"
            onClick={() => void history.refetch()}
          >
            Zkusit znovu
          </Button>
        </AlertDescription>
      </Alert>
    )
  }
  if (!history.data) {
    return (
      <div
        className="flex flex-col gap-3 py-3"
        aria-busy="true"
        aria-label="Načítám starší upozornění"
      >
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    )
  }

  const now = new Date()
  // one still waiting stands under „Čeká na tebe“ already (#596)
  const items = history.data.pages
    .flatMap((page) => page.items)
    .filter((item) => !waitingIds.has(item.id))
  return (
    <section
      aria-labelledby="notification-history"
      className="mt-6"
    >
      <h2
        id="notification-history"
        className="type-card-heading"
      >
        Starší upozornění
      </h2>
      <p className="text-caption text-muted-foreground">{RETENTION}</p>
      {/* a page of only waiting ones leaves no empty list behind (review #703) */}
      {items.length > 0 ? (
        <ul aria-label="Starší upozornění, seznam">
          {items.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              now={now}
              onOpen={open}
              onOpenAux={openAux}
            />
          ))}
        </ul>
      ) : null}
      {history.hasNextPage ? (
        <Button
          variant="outline"
          className="mt-4"
          disabled={history.isFetchingNextPage}
          onClick={() => void history.fetchNextPage()}
        >
          {history.isFetchingNextPage ? <Loader2 className="animate-spin" /> : null}
          Ukázat další
        </Button>
      ) : null}
    </section>
  )
}
