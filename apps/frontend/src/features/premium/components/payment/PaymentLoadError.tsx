import { RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

export function PaymentLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Platbu se nepodařilo načíst</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>{message}</span>
        <Button
          variant="outline"
          size="lg"
          onClick={onRetry}
        >
          <RefreshCw aria-hidden />
          Zkusit znovu
        </Button>
      </AlertDescription>
    </Alert>
  )
}
