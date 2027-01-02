import { useRef, useState } from "react"
import { Check, ChevronDown, Loader2, LogOut } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/**
 * „Jdu · koná se ▾“ (N40, N39, Figma A-05g · Lišta s akcí): my place and whether the event
 * happens (PO-06, #533) as one outline button; its menu says „Jdeš na akci“ and holds „Odhlásit
 * se z akce“ — a quiet item, never a second button beside the state — confirmed in a dialog, so
 * a stray tap doesn't give the place away (A-05b). The page puts it after its main „Sdílet
 * odkaz“ while that is the next step (#538).
 */
export function GoingMenu({
  label,
  isPending,
  onLeave,
}: {
  label: string
  isPending: boolean
  /** Resolves once done, and the dialog closes; rejects, and it stays open to try again. */
  onLeave: () => Promise<unknown>
}) {
  const [isConfirming, setIsConfirming] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={buttonRef}
            variant="outline"
            size="lg"
            data-participation="leave"
            disabled={isPending}
          >
            <Check
              aria-hidden
              className="size-4"
            />
            {label}
            <ChevronDown
              aria-hidden
              className="size-4"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="min-w-(--radix-dropdown-menu-trigger-width)"
        >
          <DropdownMenuLabel className="text-muted-foreground">Jdeš na akci</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => setIsConfirming(true)}>
            <LogOut aria-hidden />
            Odhlásit se z akce
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={isConfirming}
        isSending={isPending}
        onOpenChange={setIsConfirming}
      >
        <DialogContent
          shape="question"
          // the menu's item that opened it is gone by then
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            buttonRef.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>Odhlásit se z akce?</DialogTitle>
            <DialogDescription>Místo se uvolní pro další zájemce.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button
                variant="outline"
                disabled={isPending}
              >
                Zpět
              </Button>
            </DialogClose>
            <Button
              disabled={isPending}
              onClick={async () => {
                try {
                  await onLeave()
                  setIsConfirming(false)
                } catch {
                  // the page's toast says why; the dialog stays to try again
                }
              }}
            >
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              Odhlásit se
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
