import { useId, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Copy, Link2, Mail, X } from "lucide-react"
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import {
  groupEmailInvitesQueryOptions,
  groupInviteQueryOptions,
} from "@/features/groups/api/groupInviteQueryOptions"
import {
  DEFAULT_MAX_USES,
  DEFAULT_VALID_DAYS,
  INVITE_MAX_USES,
  INVITE_VALID_DAYS,
  type GroupInvite,
  type InviteOptions,
} from "@/features/groups/api/groupInviteSchemas"
import {
  useCreateGroupInvite,
  useRevokeGroupEmailInvite,
  useRevokeGroupInvite,
  useSendGroupInviteEmail,
} from "@/features/groups/hooks/useGroupInvite"
import {
  inviteUseLine,
  inviteValidUntil,
  maxUsesLabel,
  validDaysLabel,
} from "@/features/groups/lib/groupInvite"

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
 * „Pozvánka bez schvalování“ in the group's management (#352, Figma D-07h, D-07hd): a block on
 * the page like „Pozvi kamaráda“ on Můj profil, no card. „Sdílet pozvánku“ stays as it was, the
 * group's page (team 5. 12.). Whoever comes through an invite joins at once, also a closed group,
 * so neither lets in just anyone (team 5. 12.):
 *
 * - „Odkaz pro chat“: anyone who gets it joins, forwarded too, so the admin chooses how long it
 *   is valid and how many may join; the count shows how many did. A new one stops the old.
 * - „Osobní pozvánky e-mailem“: one per address, used once and only by an account on it; the
 *   waiting ones are listed and can be revoked.
 */
export function GroupInviteLinkSection({ groupId, groupName, isClosed }: Props) {
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col gap-2">
        <h2
          id={headingId}
          className="type-card-heading"
        >
          Pozvánka bez schvalování
        </h2>
        <p className="text-body text-muted-foreground">
          {isClosed
            ? "Kdo přijde přes pozvánku, je rovnou členem, bez žádosti a schvalování."
            : "Kdo přijde přes pozvánku, je po přihlášení rovnou členem."}
        </p>
      </div>
      <SharedLink groupId={groupId} />
      <EmailInvites
        groupId={groupId}
        groupName={groupName}
      />
    </section>
  )
}

function SharedLink({ groupId }: { groupId: string }) {
  const invite = useQuery(groupInviteQueryOptions(groupId))
  const headingId = useId()
  const isCurrent = invite.data && !invite.data.isExpired && !invite.data.isUsedUp

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3"
    >
      <h3
        id={headingId}
        className="font-semibold"
      >
        Odkaz pro chat
      </h3>
      <p className="text-body text-muted-foreground">
        Přidá se přes něj každý, kdo ho dostane, i přeposlaný. Proto platí jen omezenou dobu a pro
        omezený počet lidí.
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
      ) : isCurrent && invite.data ? (
        <CurrentLink
          groupId={groupId}
          invite={invite.data}
        />
      ) : (
        <NewLink
          groupId={groupId}
          previous={invite.data ?? null}
        />
      )}
    </section>
  )
}

/** The two choices of a new link: how long, and how many people. */
function LinkOptions({
  options,
  onChange,
}: {
  options: InviteOptions
  onChange: (options: InviteOptions) => void
}) {
  const daysId = useId()
  const usesId = useId()
  const chip =
    "h-10 rounded-full px-4 data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:font-semibold data-[state=on]:text-background"
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <p
          id={daysId}
          className="text-sm font-semibold"
        >
          Platnost
        </p>
        <ToggleGroup
          type="single"
          aria-labelledby={daysId}
          value={String(options.validDays)}
          // a single group can be emptied by a second click; the choice stays then
          onValueChange={(next) => {
            const validDays = INVITE_VALID_DAYS.find((days) => String(days) === next)
            if (validDays) onChange({ ...options, validDays })
          }}
          spacing={2}
          className="flex-wrap"
        >
          {INVITE_VALID_DAYS.map((days) => (
            <ToggleGroupItem
              key={days}
              value={String(days)}
              variant="outline"
              className={chip}
            >
              {validDaysLabel(days)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="flex flex-col gap-2">
        <p
          id={usesId}
          className="text-sm font-semibold"
        >
          Kolik lidí se přes něj přidá
        </p>
        <ToggleGroup
          type="single"
          aria-labelledby={usesId}
          value={String(options.maxUses)}
          onValueChange={(next) => {
            const maxUses = INVITE_MAX_USES.find((uses) => String(uses) === next)
            if (maxUses) onChange({ ...options, maxUses })
          }}
          spacing={2}
          className="flex-wrap"
        >
          {INVITE_MAX_USES.map((uses) => (
            <ToggleGroupItem
              key={uses}
              value={String(uses)}
              variant="outline"
              aria-label={maxUsesLabel(uses)}
              className={chip}
            >
              {uses}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  )
}

const defaultOptions = (): InviteOptions => ({
  validDays: DEFAULT_VALID_DAYS,
  maxUses: DEFAULT_MAX_USES,
})

/** No link yet, revoked, expired or used up: the choices and one button to create it. */
function NewLink({ groupId, previous }: { groupId: string; previous: GroupInvite | null }) {
  const create = useCreateGroupInvite(groupId)
  const [options, setOptions] = useState(defaultOptions)
  return (
    <div className="flex flex-col items-start gap-4">
      {previous?.isUsedUp ? (
        <p className="text-caption text-muted-foreground">
          Přes poslední odkaz se přidal plný počet lidí, vytvoř nový.
        </p>
      ) : previous?.isExpired ? (
        <p className="text-caption text-muted-foreground">Poslední odkaz vypršel, vytvoř nový.</p>
      ) : null}
      <LinkOptions
        options={options}
        onChange={setOptions}
      />
      <Button
        variant="outline"
        size="lg"
        className="h-11"
        disabled={create.isPending}
        onClick={() =>
          create.mutate(options, {
            onError: (error) => toast.error(error.message),
          })
        }
      >
        <Link2 />
        {create.isPending ? "Vytvářím…" : previous ? "Vytvořit nový odkaz" : "Vytvořit odkaz"}
      </Button>
    </div>
  )
}

function CurrentLink({ groupId, invite }: { groupId: string; invite: GroupInvite }) {
  const linkId = useId()
  const [dialog, setDialog] = useState<"regenerate" | "revoke" | null>(null)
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
      <p className="text-caption text-muted-foreground">
        {inviteValidUntil(invite.expiresAt)} · {inviteUseLine(invite.useCount, invite.maxUses)}
      </p>
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap">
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

/** The personal invites: the button, and the ones that still wait, each revocable. */
function EmailInvites({ groupId, groupName }: { groupId: string; groupName: string }) {
  const invites = useQuery(groupEmailInvitesQueryOptions(groupId))
  const revoke = useRevokeGroupEmailInvite(groupId)
  const headingId = useId()
  const [isSending, setIsSending] = useState(false)

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3"
    >
      <h3
        id={headingId}
        className="font-semibold"
      >
        Osobní pozvánky e-mailem
      </h3>
      <p className="text-body text-muted-foreground">
        Pozvánka platí jen pro adresu, na kterou ji pošleš, a jde použít jednou. Přeposlaná nikoho
        dalšího nepustí.
      </p>
      <Button
        variant="outline"
        size="lg"
        className="h-11 w-full md:w-fit"
        onClick={() => setIsSending(true)}
      >
        <Mail /> Poslat pozvánku e-mailem
      </Button>
      {invites.error ? (
        <p
          role="alert"
          className="text-sm"
        >
          Odeslané pozvánky se nepodařilo načíst.
        </p>
      ) : invites.data && invites.data.length > 0 ? (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">Čekají na přijetí ({invites.data.length})</p>
          <ul>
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
      <SendEmailDialog
        groupId={groupId}
        groupName={groupName}
        isOpen={isSending}
        onClose={() => setIsSending(false)}
      />
    </section>
  )
}

/** Figma D-07id: the address; the invite goes there, also to someone without an account. */
function SendEmailDialog({
  groupId,
  groupName,
  isOpen,
  onClose,
}: {
  groupId: string
  groupName: string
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
          Pošleme osobní pozvánku do skupiny {groupName}. Platí 14 dní, jen pro tuhle adresu a jde
          použít jednou. Funguje i pro někoho, kdo ještě nemá účet.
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
  const [options, setOptions] = useState(defaultOptions)
  const close = () => {
    create.reset()
    setOptions(defaultOptions())
    onClose()
  }
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen && !create.isPending) close()
      }}
    >
      <DialogContent className="border-card-border">
        <DialogTitle>Vytvořit nový odkaz?</DialogTitle>
        <DialogDescription>
          Starý odkaz hned přestane platit. Kdo ho ještě nepoužil, potřebuje ten nový.
        </DialogDescription>
        <LinkOptions
          options={options}
          onChange={setOptions}
        />
        {create.isError ? (
          <p
            role="alert"
            className="text-sm text-destructive"
          >
            {create.error.message}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={create.isPending}
            onClick={close}
          >
            Zrušit
          </Button>
          <Button
            disabled={create.isPending}
            onClick={() =>
              create.mutate(options, {
                onSuccess: () => {
                  toast.success("Nový odkaz je připravený.")
                  close()
                },
              })
            }
          >
            {create.isPending ? "Vytvářím…" : "Vytvořit nový odkaz"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
  const close = () => {
    revoke.reset()
    onClose()
  }
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen && !revoke.isPending) close()
      }}
    >
      <DialogContent className="border-card-border">
        <DialogTitle>Zneplatnit odkaz?</DialogTitle>
        <DialogDescription>
          Přes odkaz se už nikdo nepřidá. Kdo už je členem, zůstává. Osobní pozvánky e-mailem platí
          dál.
        </DialogDescription>
        {revoke.isError ? (
          <p
            role="alert"
            className="text-sm text-destructive"
          >
            {revoke.error.message}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={revoke.isPending}
            onClick={close}
          >
            Zrušit
          </Button>
          <Button
            variant="destructive"
            disabled={revoke.isPending}
            onClick={() =>
              revoke.mutate(undefined, {
                onSuccess: () => {
                  toast.success("Odkaz už neplatí.")
                  close()
                },
              })
            }
          >
            {revoke.isPending ? "Zneplatňuji…" : "Zneplatnit odkaz"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
