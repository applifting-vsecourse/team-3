import { Loader2 } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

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
        <Alert variant="destructive">
          <AlertTitle>Starší upozornění se nepodařilo načíst</AlertTitle>
          <AlertDescription>Zkontroluj připojení a zkus to znovu.</AlertDescription>
        </Alert>
      ) : null}
      {hasMore ? (
        <Button
          variant="outline"
          className="h-11 aria-disabled:opacity-50"
          // not `disabled`, and it stays under the error: the focus would be lost with it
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
