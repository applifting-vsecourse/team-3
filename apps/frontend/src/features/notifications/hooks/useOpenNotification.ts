import type { MouseEvent } from "react"
import { useRouter } from "@tanstack/react-router"

import type { AppNotification } from "@/features/notifications/api/notificationsSchemas"
import { useMarkNotificationRead } from "@/features/notifications/hooks/useNotificationMutations"

/**
 * What opening an upozornění does (#86): it is marked read — in a new tab or window too (review
 * #398) — and leads on to its detail, unless the browser's own handling of the click is wanted.
 */
export function useOpenNotification(onNavigate?: () => void) {
  const markRead = useMarkNotificationRead()
  const router = useRouter()
  return {
    open: (event: MouseEvent<HTMLAnchorElement>, item: AppNotification) => {
      if (!item.readAt) markRead.mutate(item.id)
      // a new tab or window keeps the browser's own handling
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
      event.preventDefault()
      onNavigate?.()
      void router.navigate({ href: item.path })
    },
    // the middle button opens a new tab without a click event
    openAux: (event: MouseEvent<HTMLAnchorElement>, item: AppNotification) => {
      if (event.button === 1 && !item.readAt) markRead.mutate(item.id)
    },
  }
}
