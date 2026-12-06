import { useSyncExternalStore } from "react"
import { onlineManager } from "@tanstack/react-query"
import { WifiOff } from "lucide-react"

/**
 * Without a connection a list that can't load keeps showing what it had (QA-A083): a tab or a
 * filter switched offline looks current while it isn't. A thin bar says so, as Gmail and Slack
 * do, and goes away once the connection is back (React Query then reloads on its own).
 */
export function OfflineBanner() {
  const isOnline = useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
    () => true,
  )
  if (isOnline) return null
  return (
    <p
      role="status"
      className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-foreground px-4 py-2 text-sm text-background"
    >
      <WifiOff
        aria-hidden
        className="size-4"
      />
      Nejsi připojený k internetu. Ukazujeme naposledy načtená data.
    </p>
  )
}
