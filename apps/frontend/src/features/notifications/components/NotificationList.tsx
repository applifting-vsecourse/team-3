import { useEffect } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Bell } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

import {
  notificationKeys,
  notificationListQueryOptions,
} from "@/features/notifications/api/notificationsQueryOptions"
import { NotificationRow } from "@/features/notifications/components/NotificationRow"
import { useOpenNotification } from "@/features/notifications/hooks/useOpenNotification"

type NotificationListProps = {
  viewerId: string
  /** After a click on one, before it leads on: the panel closes (C-07d). */
  onNavigate?: () => void
}

/**
 * The upozornění (#86, Figma C-07, C-07d, Upozornění/Řádek): newest first, the unread with a
 * dot and bold text (colour alone is not enough). Each is a link to its detail and opening it
 * marks it read. Loading, empty and error, as every list (DESIGN.md).
 */
export function NotificationList({ viewerId, onNavigate }: NotificationListProps) {
  const query = useQuery(notificationListQueryOptions(viewerId))
  const queryClient = useQueryClient()
  const unreadCount = query.data?.unreadCount
  // the bell asks once a minute; the list's own count is fresher, so the two agree (review #398)
  useEffect(() => {
    if (unreadCount !== undefined) {
      queryClient.setQueryData(notificationKeys.unreadCount(viewerId), unreadCount)
    }
  }, [queryClient, viewerId, unreadCount])
  const { open, openAux } = useOpenNotification(onNavigate)
  const now = new Date()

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
  if (query.data.items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
        <Bell
          className="size-8 text-muted-foreground"
          aria-hidden
        />
        <p className="text-lg font-semibold">Zatím tu nic není</p>
        <p className="max-w-75 text-sm text-muted-foreground">
          Až se u tvých akcí, skupin nebo přátel něco stane, dáme ti vědět.
        </p>
      </div>
    )
  }

  return (
    <ul aria-label="Upozornění">
      {query.data.items.map((item) => (
        <NotificationRow
          key={item.id}
          item={item}
          now={now}
          onOpen={open}
          onOpenAux={openAux}
        />
      ))}
    </ul>
  )
}
