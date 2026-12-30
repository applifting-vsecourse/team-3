import { RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { MISSING_ONE_PANEL } from "./missingOnePanelClass"

/**
 * The sections failed to load (DESIGN.md › Every list has three states): in the panel's
 * place, so the band keeps its shape, with a way to retry.
 */
export function MissingOnePanelError({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className={cn(MISSING_ONE_PANEL, "gap-2 px-6 pt-5.5 pb-6")}
    >
      <h2 className="type-feature">Akce se nepodařilo načíst</h2>
      <p className="text-body">Zkontroluj připojení a zkus to znovu.</p>
      <Button
        variant="outline"
        className="mt-4 h-11 self-start"
        onClick={onRetry}
      >
        <RefreshCw className="size-4" />
        Zkusit znovu
      </Button>
    </div>
  )
}
