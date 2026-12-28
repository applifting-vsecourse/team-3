import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type ProfileEditorFooterProps = {
  errorMessage?: string
  isSaved: boolean
  isBusy: boolean
  /** Saving now would leave the picked photo out. */
  isPreparingPhoto: boolean
  /** In the onboarding's dialog: the way back and „Teď ne“. */
  wizard?: { onBack: () => void; onSkip: () => void }
}

/** Under both columns: how the save went and the buttons. */
export function ProfileEditorFooter({
  errorMessage,
  isSaved,
  isBusy,
  isPreparingPhoto,
  wizard,
}: ProfileEditorFooterProps) {
  return (
    <div className="space-y-6">
      {errorMessage ? (
        <p
          role="alert"
          className="text-sm text-destructive"
        >
          {errorMessage}
        </p>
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
          wizard &&
            "sticky -bottom-5 z-10 -mx-1 border-t border-card-border bg-background px-1 pt-3 pb-8 sm:-bottom-7 sm:pb-10",
        )}
      >
        {wizard ? (
          <>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              disabled={isBusy}
              onClick={wizard.onBack}
            >
              Zpět
            </Button>
            <Button
              type="button"
              variant="link"
              className="min-h-11 sm:ml-auto"
              disabled={isBusy}
              onClick={wizard.onSkip}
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
          {isBusy ? "Ukládám…" : wizard ? "Uložit a ukázat akce" : "Uložit změny"}
        </Button>
      </div>
    </div>
  )
}
