import type { MouseEvent } from "react"
import { ChevronRight } from "lucide-react"

import { cn } from "@/lib/utils"

import type { AppNotification } from "@/features/notifications/api/notificationsSchemas"
import { NotificationPicture } from "@/features/notifications/components/NotificationPicture"
import { notificationTime } from "@/features/notifications/lib/notifications"

type NotificationRowProps = {
  item: AppNotification
  now: Date
  /** Under „Čeká na tebe“ the heading says it, so no dot. */
  isWaiting?: boolean
  onOpen: (event: MouseEvent<HTMLAnchorElement>, item: AppNotification) => void
  onOpenAux: (event: MouseEvent<HTMLAnchorElement>, item: AppNotification) => void
}

const ROW = "-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 outline-none focus-visible:ring-2"

/**
 * One row (Figma Upozornění/Řádek): the whole of it is one link with the arrow, a request as well
 * as news; it is decided where it leads. One that leads nowhere is only text.
 */
export function NotificationRow({
  item,
  now,
  isWaiting = false,
  onOpen,
  onOpenAux,
}: NotificationRowProps) {
  const isUnread = item.unreadIds.length > 0
  const content = (
    <>
      <NotificationPicture item={item} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm wrap-anywhere">
          {isUnread ? <span className="sr-only">Nepřečtené:</span> : null}{" "}
          {item.parts.map(({ text, isStrong }, i) =>
            isStrong ? (
              <strong
                key={i}
                className="font-semibold"
              >
                {text}
              </strong>
            ) : (
              text
            ),
          )}
        </span>
        {/* a space for the link's name; flex lays it out as nothing */}{" "}
        <time
          dateTime={item.createdAt.toISOString()}
          className="text-caption text-muted-foreground"
        >
          {notificationTime(item.createdAt, now)}
        </time>
      </span>
      {isUnread && !isWaiting ? (
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-full bg-foreground"
        />
      ) : null}
    </>
  )
  return (
    <li data-notification={item.id}>
      {item.path ? (
        <a
          href={item.path}
          onClick={(event) => onOpen(event, item)}
          onAuxClick={(event) => onOpenAux(event, item)}
          className={cn(ROW, "hover:bg-accent focus-visible:ring-ring")}
        >
          {content}
          <ChevronRight
            aria-hidden
            className="size-4 shrink-0"
          />
        </a>
      ) : (
        // not a stop for Tab, but the focus can be put here after „Ukázat starší“
        <div
          tabIndex={-1}
          className={cn(ROW, "focus-visible:ring-ring")}
        >
          {content}
        </div>
      )}
    </li>
  )
}
