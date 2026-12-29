import { Loader2 } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type ProfileEditorFooterProps = {
  errorMessage?: string
  isSaved: boolean
  isBusy: boolean
  /** Saving now would leave the picked photo out. */
  isPreparingPhoto: boolean
  /** In the onboarding's dialog: the way back and „Teď ne“. */
  onboarding?: { onBack: () => void; onSkip: () => void }
}

/** Under both columns: how the save went and the buttons. */
export function ProfileEditorFooter({
  errorMessage,
  isSaved,
  isBusy,
  isPreparingPhoto,
  onboarding,
}: ProfileEditorFooterProps) {
  return (
    <div className="space-y-6">
      {errorMessage ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      {isSaved ? (
        <p
          role="status"
          className="text-sm"
        >
          Profil je uložený.
        </p>
      ) : null}
      <div
        className={cn(
          "flex flex-wrap items-center gap-2",
          // sticky to the dialog's own bottom edge, past the scroll area's padding (py-5,
          // sm:py-7): at bottom-0 it stopped above it and the fields showed below the bar
          onboarding &&
            "sticky -bottom-5 z-10 -mx-1 border-t border-card-border bg-background px-1 pt-3 pb-8 sm:-bottom-7 sm:pb-10",
        )}
      >
        {onboarding ? (
          <>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              disabled={isBusy}
              onClick={onboarding.onBack}
            >
              Zpět
            </Button>
            <Button
              type="button"
              variant="link"
              className="min-h-11 sm:ml-auto"
              disabled={isBusy}
              onClick={onboarding.onSkip}
            >
              Teď ne
            </Button>
          </>
        ) : null}
        <Button
          type="submit"
          className="min-h-11"
          disabled={isBusy || isPreparingPhoto}
        >
          {isBusy ? <Loader2 className="animate-spin" /> : null}
          {onboarding ? "Uložit a ukázat akce" : "Uložit změny"}
        </Button>
      </div>
    </div>
  )
}
