import { RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

export function EventDetailError({ onRetry }: { onRetry?: () => void }) {
  return (
    <>
      <h1 className="sr-only">Detail akce</h1>
      <Alert variant="destructive">
        <AlertTitle>Akci se nepodařilo načíst</AlertTitle>
        <AlertDescription className="flex items-center justify-between gap-3">
          {/* ky's message is a URL and a status code; it stays in the console */}
          <span>Zkontroluj připojení a zkus to znovu.</span>
          {onRetry ? (
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
            >
              <RefreshCw className="size-4" />
              Zkusit znovu
            </Button>
          ) : null}
        </AlertDescription>
      </Alert>
    </>
  )
}
