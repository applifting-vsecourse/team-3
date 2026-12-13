import { useId, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { useSendGroupInviteEmail } from "@/features/groups/hooks/useGroupInvite"

/**
 * Figma D-07id (#742): the address and „Poslat“. The e-mail carries a one-time link like the one
 * to copy, valid 7 days, for whoever opens it; the address isn't kept, so no list waits here
 * (PO 6.–7. 12.).
 */
export function EmailInviteDialog({
  groupId,
  isOpen,
  onClose,
}: {
  groupId: string
  isOpen: boolean
  onClose: () => void
}) {
  const send = useSendGroupInviteEmail(groupId)
  const [email, setEmail] = useState("")
  const emailId = useId()
  const errorId = useId()
  const close = () => {
    send.reset()
    setEmail("")
    onClose()
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen && !send.isPending) close()
      }}
    >
      <DialogContent className="border-card-border">
        <DialogTitle>Pozvánka e-mailem</DialogTitle>
        <DialogDescription>
          Pošleme odkaz s pozvánkou. Kdo ho otevře, je rovnou členem bez schvalování, i když ještě
          nemá účet. Odkaz platí 7 dní a jde použít jednou.
        </DialogDescription>
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            send.mutate(email.trim(), {
              onSuccess: () => {
                toast.success("Pozvánka je odeslaná.")
                setEmail("")
              },
            })
          }}
        >
          <Label htmlFor={emailId}>E-mail</Label>
          <div className="flex items-start gap-2">
            <Input
              id={emailId}
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={send.isError || undefined}
              aria-describedby={send.isError ? errorId : undefined}
              className="h-11 min-w-0 flex-1"
            />
            <Button
              type="submit"
              size="lg"
              className="h-11"
              disabled={send.isPending}
            >
              {send.isPending ? "Posílám…" : "Poslat"}
            </Button>
          </div>
          {send.isError ? (
            <p
              id={errorId}
              role="alert"
              className="text-sm text-destructive"
            >
              {send.error.message}
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={close}
          >
            Zavřít
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
