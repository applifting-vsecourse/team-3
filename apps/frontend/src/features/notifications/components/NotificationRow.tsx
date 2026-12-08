import type { MouseEvent, ReactNode } from "react"

import { cn } from "@/lib/utils"

import type { AppNotification } from "@/features/notifications/api/notificationsSchemas"
import { notificationTime } from "@/features/notifications/lib/notifications"

type NotificationRowProps = {
  item: AppNotification
  now: Date
  onOpen: (event: MouseEvent<HTMLAnchorElement>, item: AppNotification) => void
  onOpenAux: (event: MouseEvent<HTMLAnchorElement>, item: AppNotification) => void
  /** Under the link, outside it: the buttons of a „Čeká na tebe“ row (N13). */
  actions?: ReactNode
}

/** One upozornění (Figma Upozornění/Řádek): unread = a dot and bold text, never colour alone. */
export function NotificationRow({ item, now, onOpen, onOpenAux, actions }: NotificationRowProps) {
  const isUnread = item.readAt === null
  return (
    <li className="border-b border-border">
      <a
        href={item.path}
        onClick={(event) => onOpen(event, item)}
        onAuxClick={(event) => onOpenAux(event, item)}
        className="-mx-2 flex gap-3 rounded-md px-2 py-3 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span
          className={cn(
            "mt-1.5 size-2 shrink-0 rounded-full",
            isUnread ? "bg-foreground" : "bg-transparent",
          )}
          aria-hidden
        />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className={cn("text-sm", isUnread && "font-semibold")}>
            {isUnread ? <span className="sr-only">Nepřečtené:</span> : null}
            {isUnread ? " " : null}
            {item.text}
          </span>
          {/* a space for the link's name; flex lays it out as nothing */}{" "}
          <time
            dateTime={item.createdAt.toISOString()}
            className="text-xs text-muted-foreground"
          >
            {notificationTime(item.createdAt, now)}
          </time>
        </span>
      </a>
      {actions}
    </li>
  )
}
