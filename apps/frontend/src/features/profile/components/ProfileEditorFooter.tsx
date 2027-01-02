import { useLayoutEffect, useRef, type ReactElement } from "react"
import { Loader2 } from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type ProfileEditorFooterProps = {
  errorMessage?: string
  backToProfile?: ReactElement
  isSaved: boolean
  isBusy: boolean
  /** Something to save: outside the onboarding the button then stays in view. */
  isDirty: boolean
  /** Saving now would leave the picked photo out. */
  isPreparingPhoto: boolean
  /** In the onboarding's dialog: the way back and „Teď ne“. */
  onboarding?: { onBack: () => void; onSkip: () => void }
}

/** Disabling the submit button can drop the focus even before the saved message replaces it. */
function useSaveFocus(isBusy: boolean, isSaved: boolean, errorMessage?: string) {
  const backRef = useRef<HTMLButtonElement>(null)
  const saveRef = useRef<HTMLButtonElement>(null)
  const origin = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (isBusy) return
    const previous = origin.current
    origin.current = null
    // Someone who moved on while waiting keeps their place.
    if (!previous || document.activeElement !== document.body) return
    if (errorMessage) saveRef.current?.focus({ preventScroll: true })
    else if (isSaved) {
      const target = previous.isConnected ? previous : backRef.current
      target?.focus({ preventScroll: true })
    }
  }, [isBusy, isSaved, errorMessage])
  const rememberFocus = (button: HTMLButtonElement) => {
    // Implicit submission with Enter clicks the button while focus is still in the field.
    const active = document.activeElement
    origin.current = active instanceof HTMLElement && button.form?.contains(active) ? active : null
  }
  return { backRef, saveRef, rememberFocus }
}

/** Under both columns: how the save went and the buttons. */
export function ProfileEditorFooter({
  errorMessage,
  backToProfile,
  isSaved,
  isBusy,
  isDirty,
  isPreparingPhoto,
  onboarding,
}: ProfileEditorFooterProps) {
  const { backRef, saveRef, rememberFocus } = useSaveFocus(isBusy, isSaved, errorMessage)
  const isFloating = (isDirty || isSaved) && !onboarding
  return (
    <div
      data-toast-clear={isFloating ? "" : undefined}
      className={cn(
        "space-y-6",
        // the whole footer, so a refused save is said next to the button wherever one is
        isFloating &&
          "sticky bottom-16 z-10 -mx-4 border-t border-card-border bg-background px-4 py-3 md:bottom-0 md:-mx-10 md:px-10 md:py-4",
      )}
    >
      {errorMessage ? (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      ) : null}
      <div
        className={cn(
          "flex flex-wrap items-center gap-2",
          isFloating && "gap-3",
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
        {isSaved && !onboarding ? (
          <p
            role="status"
            className="min-w-0 flex-1 text-sm font-semibold md:flex-none"
          >
            Změny jsou uložené
          </p>
        ) : (
          <Button
            type="submit"
            ref={saveRef}
            onClick={(event) => rememberFocus(event.currentTarget)}
            className={cn("min-h-11", isFloating && "flex-1 md:flex-none")}
            disabled={isBusy || isPreparingPhoto}
          >
            {isBusy ? <Loader2 className="animate-spin" /> : null}
            {onboarding ? "Uložit a ukázat akce" : "Uložit změny"}
          </Button>
        )}
        {isFloating && backToProfile ? (
          <Button
            asChild
            ref={backRef}
            variant={isSaved ? "outline" : "ghost"}
            className={cn("min-h-11", !isSaved && "max-md:order-first")}
          >
            {backToProfile}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
