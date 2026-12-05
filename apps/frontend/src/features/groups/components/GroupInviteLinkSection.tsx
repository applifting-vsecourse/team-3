import { useId, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Copy, Link2, Mail } from "lucide-react"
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
import { Skeleton } from "@/components/ui/skeleton"

import { groupInviteQueryOptions } from "@/features/groups/api/groupInviteQueryOptions"
import type { GroupInvite } from "@/features/groups/api/groupInviteSchemas"
import {
  useCreateGroupInvite,
  useRevokeGroupInvite,
  useSendGroupInviteEmail,
} from "@/features/groups/hooks/useGroupInvite"
import { inviteValidUntil } from "@/features/groups/lib/groupInvite"

type Props = {
  groupId: string
  groupName: string
  /** A closed group's invitee skips the approval — the sentence says so. */
  isClosed: boolean
}

const copy = async (url: string) => {
  try {
    await navigator.clipboard.writeText(url)
    toast.success("Odkaz je zkopírovaný.")
  } catch {
    toast.error("Odkaz se nepodařilo zkopírovat.")
  }
}

/**
 * „Pozvánka bez schvalování“ in the group's management (#352): a block on the page like „Pozvi
 * kamaráda“ on Můj profil, no card. „Sdílet pozvánku“ stays as it was, the group's page (team
 * 5. 12.); this is the admins' own link, through which anyone joins at once, also a closed
 * group. It is valid 14 days; any admin sends it by e-mail, draws a new one (the old stops) or
 * revokes it, each of the last two confirmed first.
 */
export function GroupInviteLinkSection({ groupId, groupName, isClosed }: Props) {
  const invite = useQuery(groupInviteQueryOptions(groupId))
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3"
    >
      <h2
        id={headingId}
        className="type-card-heading"
      >
        Pozvánka bez schvalování
      </h2>
      <p className="text-body text-muted-foreground">
        {isClosed
          ? "Kdo přijde přes odkaz, je rovnou členem, bez žádosti a schvalování."
          : "Kdo přijde přes odkaz, je po přihlášení rovnou členem."}{" "}
        Odkaz platí 14 dní a kdykoli ho můžeš zneplatnit.
      </p>
      {invite.error ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-2"
        >
          <p className="text-sm">Odkaz s pozvánkou se nepodařilo načíst.</p>
          <Button
            variant="outline"
            className="min-h-10"
            onClick={() => void invite.refetch()}
          >
            Zkusit znovu
          </Button>
        </div>
      ) : invite.isPending ? (
        <Skeleton
          role="status"
          aria-label="Načítám odkaz s pozvánkou"
          className="h-10 w-48"
        />
      ) : invite.data && !invite.data.isExpired ? (
        <CurrentInvite
          groupId={groupId}
          groupName={groupName}
          invite={invite.data}
        />
      ) : (
        <NoInvite
          groupId={groupId}
          expired={invite.data?.isExpired ? invite.data : null}
        />
      )}
    </section>
  )
}

/** No link yet, revoked, or expired: one button to create it. */
function NoInvite({ groupId, expired }: { groupId: string; expired: GroupInvite | null }) {
  const create = useCreateGroupInvite(groupId)
  return (
    <div className="flex flex-col items-start gap-2">
      {expired ? (
        <p className="text-caption text-muted-foreground">
          Poslední odkaz vypršel, vytvoř nový.
        </p>
      ) : null}
      <Button
        variant="outline"
        size="lg"
        className="h-11"
        disabled={create.isPending}
        onClick={() =>
          create.mutate(undefined, {
            onError: (error) => toast.error(error.message),
          })
        }
      >
        <Link2 />
        {create.isPending ? "Vytvářím…" : expired ? "Vytvořit nový odkaz" : "Vytvořit odkaz"}
      </Button>
    </div>
  )
}

function CurrentInvite({
  groupId,
  groupName,
  invite,
}: {
  groupId: string
  groupName: string
  invite: GroupInvite
}) {
  const linkId = useId()
  const [dialog, setDialog] = useState<"email" | "regenerate" | "revoke" | null>(null)
  const close = () => setDialog(null)

  return (
    <>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-2 md:min-w-48">
          <Label htmlFor={linkId}>Odkaz s pozvánkou</Label>
          <Input
            id={linkId}
            readOnly
            value={invite.url}
            onFocus={(event) => event.currentTarget.select()}
            className="h-10"
          />
        </div>
        <Button
          variant="outline"
          size="lg"
          className="h-11"
          onClick={() => void copy(invite.url)}
        >
          <Copy /> Kopírovat
        </Button>
      </div>
      <p className="text-caption text-muted-foreground">{inviteValidUntil(invite.expiresAt)}</p>
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap">
        <Button
          variant="outline"
          size="lg"
          className="h-11"
          onClick={() => setDialog("email")}
        >
          <Mail /> Poslat e-mailem
        </Button>
        <Button
          variant="ghost"
          size="lg"
          className="h-11"
          onClick={() => setDialog("regenerate")}
        >
          Vytvořit nový odkaz
        </Button>
        <Button
          variant="ghost"
          size="lg"
          className="h-11 text-destructive hover:text-destructive"
          onClick={() => setDialog("revoke")}
        >
          Zneplatnit
        </Button>
      </div>
      <SendEmailDialog
        groupId={groupId}
        groupName={groupName}
        validUntil={inviteValidUntil(invite.expiresAt)}
        isOpen={dialog === "email"}
        onClose={close}
      />
      <RegenerateDialog
        groupId={groupId}
        isOpen={dialog === "regenerate"}
        onClose={close}
      />
      <RevokeDialog
        groupId={groupId}
        isOpen={dialog === "revoke"}
        onClose={close}
      />
    </>
  )
}

/** Figma D-07h: the address, the link goes there; also to someone without an account. */
function SendEmailDialog({
  groupId,
  groupName,
  validUntil,
  isOpen,
  onClose,
}: {
  groupId: string
  groupName: string
  validUntil: string
  isOpen: boolean
  onClose: () => void
}) {
  const send = useSendGroupInviteEmail(groupId)
  const [email, setEmail] = useState("")
  const emailId = useId()
  const errorId = useId()
  const finish = () => {
    send.reset()
    setEmail("")
    onClose()
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen && !send.isPending) finish()
      }}
    >
      <DialogContent className="border-card-border">
        <DialogTitle>Poslat pozvánku e-mailem</DialogTitle>
        <DialogDescription>
          Pošleme odkaz s pozvánkou do skupiny {groupName}. Funguje i pro někoho, kdo ještě nemá
          účet. {validUntil}.
        </DialogDescription>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            send.mutate(email.trim(), {
              onSuccess: () => {
                toast.success("Pozvánka je odeslaná.")
                finish()
              },
            })
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor={emailId}>E-mail</Label>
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
              className="h-10"
            />
            {send.isError ? (
              <p
                id={errorId}
                role="alert"
                className="text-sm text-destructive"
              >
                {send.error.message}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={send.isPending}
              onClick={finish}
            >
              Zrušit
            </Button>
            <Button
              type="submit"
              disabled={send.isPending}
            >
              {send.isPending ? "Posílám…" : "Poslat pozvánku"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RegenerateDialog({
  groupId,
  isOpen,
  onClose,
}: {
  groupId: string
  isOpen: boolean
  onClose: () => void
}) {
  const create = useCreateGroupInvite(groupId)
  return (
    <ConfirmDialog
      isOpen={isOpen}
      isPending={create.isPending}
      error={create.error}
      title="Vytvořit nový odkaz?"
      description="Starý odkaz hned přestane platit. Kdo ho ještě nepoužil, potřebuje ten nový. Nový platí 14 dní."
      confirmLabel={create.isPending ? "Vytvářím…" : "Vytvořit nový odkaz"}
      onConfirm={() =>
        create.mutate(undefined, {
          onSuccess: () => {
            toast.success("Nový odkaz je připravený.")
            onClose()
          },
        })
      }
      onClose={() => {
        create.reset()
        onClose()
      }}
    />
  )
}

function RevokeDialog({
  groupId,
  isOpen,
  onClose,
}: {
  groupId: string
  isOpen: boolean
  onClose: () => void
}) {
  const revoke = useRevokeGroupInvite(groupId)
  return (
    <ConfirmDialog
      isOpen={isOpen}
      isPending={revoke.isPending}
      error={revoke.error}
      title="Zneplatnit odkaz?"
      description="Přes odkaz se už nikdo nepřidá, ani z odeslaných e-mailů. Kdo už je členem, zůstává."
      confirmLabel={revoke.isPending ? "Zneplatňuji…" : "Zneplatnit odkaz"}
      isDestructive
      onConfirm={() =>
        revoke.mutate(undefined, {
          onSuccess: () => {
            toast.success("Odkaz už neplatí.")
            onClose()
          },
        })
      }
      onClose={() => {
        revoke.reset()
        onClose()
      }}
    />
  )
}

function ConfirmDialog({
  isOpen,
  isPending,
  error,
  title,
  description,
  confirmLabel,
  isDestructive = false,
  onConfirm,
  onClose,
}: {
  isOpen: boolean
  isPending: boolean
  error: Error | null
  title: string
  description: string
  confirmLabel: string
  isDestructive?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen && !isPending) onClose()
      }}
    >
      <DialogContent className="border-card-border">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {error ? (
          <p
            role="alert"
            className="text-sm text-destructive"
          >
            {error.message}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={isPending}
            onClick={onClose}
          >
            Zrušit
          </Button>
          <Button
            variant={isDestructive ? "destructive" : "default"}
            disabled={isPending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
