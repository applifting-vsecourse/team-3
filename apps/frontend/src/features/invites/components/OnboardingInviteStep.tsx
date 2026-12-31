import { useRef } from "react"
import { Loader2, UserPlus } from "lucide-react"

import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"

import type { Inviter } from "@/features/invites/api/invitesSchemas"

type OnboardingInviteStepProps = {
  inviter: Inviter
  isSaving: boolean
  error?: string
  onAccept: () => void
  onDecline: () => void
}

/**
 * „{jméno} tě sem zve“ (#406, brief §4): the onboarding's last step, only with a valid invite,
 * in the window of „Máš vybráno!“ (the band on top, the card below). „Poslat žádost“ is the
 * default (#554, PO 29. 11.): a friend request the inviter accepts or rejects, never friends at
 * once. „Teď ne“ (or Escape) goes on without it; the inviter still hears who joined.
 */
export function OnboardingInviteStep({
  inviter,
  isSaving,
  error,
  onAccept,
  onDecline,
}: OnboardingInviteStepProps) {
  const title = useRef<HTMLHeadingElement>(null)
  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen && !isSaving) onDecline()
      }}
    >
      <DialogContent
        shape="free"
        showCloseButton={false}
        // over „Máš vybráno!“ (raised already): a second raised overlay would turn the page black
        overlayClassName="hh-wizard-overlay"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          title.current?.focus({ preventScroll: true })
        }}
        onEscapeKeyDown={(event) => {
          if (isSaving) event.preventDefault()
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
        className="max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl gap-0 overflow-y-auto rounded-2xl border-card-border p-0 motion-reduce:animate-none"
      >
        <div className="space-y-4 bg-hero p-6 text-on-hero">
          <PersonAvatar
            name={inviter.nickname}
            className="size-12"
          />
          <DialogTitle
            asChild
            className="type-title break-words focus:outline-none"
          >
            <h2
              ref={title}
              tabIndex={-1}
            >
              {inviter.nickname} tě sem zve
            </h2>
          </DialogTitle>
          <DialogDescription className="text-on-hero-muted">
            Pošli žádost o přátelství. Až ji přijme, uvidíte navzájem, kam chodíte.
          </DialogDescription>
        </div>
        <div className="space-y-4 bg-card p-6">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {/* the two answers side by side with a gap, stacked on a narrow phone */}
          <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-6">
            <Button
              type="button"
              className="min-h-11 whitespace-normal"
              disabled={isSaving}
              onClick={onAccept}
            >
              {isSaving ? <Loader2 className="animate-spin" /> : <UserPlus aria-hidden />}
              Poslat žádost o přátelství
            </Button>
            <Button
              type="button"
              variant="link"
              className="min-h-11 px-0"
              disabled={isSaving}
              onClick={onDecline}
            >
              Teď ne
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
