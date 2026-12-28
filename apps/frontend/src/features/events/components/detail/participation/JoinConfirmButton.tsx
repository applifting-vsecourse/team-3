import { useState } from "react"
import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

type JoinConfirmButtonProps = {
  /** Figma A-05 · Stavy: „Odhlásit se“ ghost under „Máš místo“ / „Jdu“, „Stáhnout žádost“ outline. */
  variant?: "ghost" | "outline"
  label: string
  title: string
  description: string
  isPending: boolean
  /** Resolves once done, and the dialog closes; rejects, and it stays open to try again. */
  onConfirm: () => Promise<unknown>
  /** A hook for the page's layout (the phone's bar, the desktop panel). */
  "data-participation"?: string
}

/**
 * Figma A-05b: leaving and withdrawing are confirmed, so a stray tap doesn't
 * give the place away (a request has its own dialog with a message, #175).
 * Like „Zrušit akci?“, the dialog waits for the answer: it doesn't close on a
 * request that may still fail. The button is `ghost`: once in, „Jdu“ / „Čeká
 * na schválení“ is what the bar says. Withdrawing a request is `outline`, as in
 * Figma A-05 · Stavy.
 */
export function JoinConfirmButton({
  variant = "ghost",
  label,
  title,
  description,
  isPending,
  onConfirm,
  "data-participation": participationSlot,
}: JoinConfirmButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
    >
      <DialogTrigger asChild>
        <Button
          variant={variant}
          size="lg"
          data-participation={participationSlot}
          // a second confirmation while the first is on its way would only fail
          disabled={isPending}
        >
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Zpět</Button>
          </DialogClose>
          <Button
            disabled={isPending}
            onClick={async () => {
              try {
                await onConfirm()
                setIsOpen(false)
              } catch {
                // the page's toast says why; the dialog stays to try again
              }
            }}
          >
            {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
