import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"

import { NotificationsFailed } from "./NotificationsFailed"

type OlderNotificationsProps = {
  hasMore: boolean
  isLoading: boolean
  hasFailed: boolean
  onShow: () => void
}

/** Under the page's list: the next older ones, and why they end. */
export function OlderNotifications({
  hasMore,
  isLoading,
  hasFailed,
  onShow,
}: OlderNotificationsProps) {
  return (
    <div className="mt-4 flex flex-col items-start gap-2">
      {hasFailed && !isLoading ? (
        <NotificationsFailed
          title="Starší upozornění se nepodařilo načíst"
          onRetry={onShow}
          className="w-full"
        />
      ) : hasMore ? (
        <Button
          variant="outline"
          className="h-11"
          // not `disabled`: that would take the focus from it
          aria-disabled={isLoading}
          onClick={isLoading ? undefined : onShow}
        >
          {isLoading ? <Loader2 className="animate-spin" /> : null}
          Ukázat starší
        </Button>
      ) : null}
      <p className="text-caption text-muted-foreground">Po 90 dnech se smažou.</p>
    </div>
  )
}
