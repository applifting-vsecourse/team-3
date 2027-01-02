import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { cn } from "@/lib/utils"

import type { AppNotification } from "@/features/notifications/api/notificationsSchemas"
import { notificationIcon } from "@/features/notifications/lib/notificationIcon"

/** Who did it, or what happened: so a row is told apart before it is read (#794). */
export function NotificationPicture({
  item: { person, type, parts },
}: {
  item: Pick<AppNotification, "person" | "type" | "parts">
}) {
  if (person) {
    return (
      <PersonAvatar
        name={person.name}
        photoKey={person.photoKey}
      />
    )
  }
  // an old sentence nothing is known about looks general too
  const isKnown = parts.some((part) => part.isStrong)
  const { icon: Icon, isEnd = false } = notificationIcon(isKnown ? type : "")
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full border",
        isEnd
          ? "border-card-border bg-card text-destructive"
          : "border-tile-border bg-secondary text-foreground",
      )}
    >
      <Icon className="size-5" />
    </span>
  )
}
