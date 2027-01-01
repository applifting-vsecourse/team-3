import { RefreshCw } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export function PlanLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>HobbyHub Plus</DialogTitle>
        <DialogDescription className="sr-only">Tarif se nepodařilo načíst.</DialogDescription>
      </DialogHeader>
      <Alert variant="destructive">
        <AlertTitle>Tarif se nepodařilo načíst</AlertTitle>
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
    </>
  )
}
