import { useId, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { X } from "lucide-react"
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

import { groupEmailInvitesQueryOptions } from "@/features/groups/api/groupInviteQueryOptions"
import {
  useRevokeGroupEmailInvite,
  useSendGroupInviteEmail,
} from "@/features/groups/hooks/useGroupInvite"
import { inviteValidUntil } from "@/features/groups/lib/groupInvite"

/** Figma D-07id: the address and „Poslat“, then the invites that still wait, each revocable. */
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
  const revoke = useRevokeGroupEmailInvite(groupId)
  const invites = useQuery(groupEmailInvitesQueryOptions(groupId))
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
        <DialogTitle>Osobní pozvánka e-mailem</DialogTitle>
        <DialogDescription>
          Komu ji pošleš, bude rovnou členem bez schvalování. Pozvánka platí jen pro jednu adresu,
          14 dní a jde použít jednou. Funguje i pro někoho, kdo ještě nemá účet.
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
        {invites.data && invites.data.length > 0 ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold">Čekající pozvánky ({invites.data.length})</p>
            <ul className="max-h-[40vh] overflow-y-auto">
              {invites.data.map((invite) => (
                <li
                  key={invite.id}
                  className="flex items-center justify-between gap-3 border-b border-border py-2"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate">{invite.email}</span>
                    <span className="text-caption text-muted-foreground">
                      {inviteValidUntil(invite.expiresAt)}
                    </span>
                  </span>
                  <Button
                    variant="ghost"
                    className="h-11 shrink-0"
                    aria-label={`Zrušit pozvánku pro ${invite.email}`}
                    disabled={revoke.isPending && revoke.variables === invite.id}
                    onClick={() =>
                      revoke.mutate(invite.id, {
                        onSuccess: () => toast.success("Pozvánka je zrušená."),
                        onError: (error) => toast.error(error.message),
                      })
                    }
                  >
                    <X /> Zrušit
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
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
