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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"

import {
  groupEmailInvitesQueryOptions,
  groupInviteLinksQueryOptions,
} from "@/features/groups/api/groupInviteQueryOptions"
import type { GroupInviteLink } from "@/features/groups/api/groupInviteSchemas"
import {
  useCreateGroupInviteLink,
  useRevokeGroupEmailInvite,
  useRevokeGroupInviteLink,
  useSendGroupInviteEmail,
} from "@/features/groups/hooks/useGroupInvite"
import {
  DEFAULT_LINK_FORM,
  inviteUseLine,
  inviteValidUntil,
  inviteValidUntilTime,
  parseLinkForm,
  type LinkForm,
  type ValidityUnit,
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
 * - „Odkaz pro chat“: anyone who gets it joins, forwarded too, so the admin types how long it is
 *   valid and how many may join, in a dialog (D-07jd). A group may have several links side by
 *   side, each admin's; the list says whose, until when and how full, and any admin revokes any.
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
      <SharedLinks groupId={groupId} />
      <EmailInvites
        groupId={groupId}
        groupName={groupName}
      />
    </section>
  )
}

function SharedLinks({ groupId }: { groupId: string }) {
  const links = useQuery(groupInviteLinksQueryOptions(groupId))
  const headingId = useId()
  const [isCreating, setIsCreating] = useState(false)
  const [revoking, setRevoking] = useState<GroupInviteLink | null>(null)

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
      <Button
        variant="outline"
        size="lg"
        className="h-11 w-full md:w-fit"
        onClick={() => setIsCreating(true)}
      >
        <Link2 /> Vytvořit odkaz
      </Button>
      {links.error ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-2"
        >
          <p className="text-sm">Odkazy s pozvánkou se nepodařilo načíst.</p>
          <Button
            variant="outline"
            className="min-h-10"
            onClick={() => void links.refetch()}
          >
            Zkusit znovu
          </Button>
        </div>
      ) : links.isPending ? (
        <Skeleton
          role="status"
          aria-label="Načítám odkazy s pozvánkou"
          className="h-10 w-48"
        />
      ) : links.data.length > 0 ? (
        <div className="flex flex-col gap-1">
          <p className="text-sm font-semibold">Aktivní odkazy ({links.data.length})</p>
          <ul>
            {links.data.map((link) => (
              <LinkRow
                key={link.id}
                link={link}
                onRevoke={() => setRevoking(link)}
              />
            ))}
          </ul>
        </div>
      ) : null}
      <CreateLinkDialog
        groupId={groupId}
        isOpen={isCreating}
        onClose={() => setIsCreating(false)}
      />
      <RevokeLinkDialog
        groupId={groupId}
        link={revoking}
        onClose={() => setRevoking(null)}
      />
    </section>
  )
}

/** One active link: whose, until when, how full; the address to copy; „Zneplatnit“. */
function LinkRow({ link, onRevoke }: { link: GroupInviteLink; onRevoke: () => void }) {
  const inputId = useId()
  const owner = link.createdBy?.nickname ?? "Bývalý správce"
  return (
    <li className="flex flex-col gap-2 border-b border-border py-3">
      <Label
        htmlFor={inputId}
        className="font-normal"
      >
        <span className="font-semibold">{owner}</span>
        <span className="text-muted-foreground">
          {" "}
          · {inviteValidUntilTime(link.expiresAt)} · {inviteUseLine(link.useCount, link.maxUses)}
        </span>
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id={inputId}
          readOnly
          value={link.url}
          onFocus={(event) => event.currentTarget.select()}
          className="h-10 min-w-0 flex-1 basis-48"
        />
        <Button
          variant="outline"
          size="lg"
          className="h-11"
          onClick={() => void copy(link.url)}
        >
          <Copy /> Kopírovat
        </Button>
        <Button
          variant="ghost"
          size="lg"
          className="h-11 text-destructive hover:text-destructive"
          aria-label={`Zneplatnit odkaz: ${owner}, ${inviteValidUntilTime(link.expiresAt)}`}
          onClick={onRevoke}
        >
          Zneplatnit
        </Button>
      </div>
    </li>
  )
}

/**
 * Figma D-07jd: how long (a number and hours or days) and how many people, checked as the API
 * checks them; the other links stay.
 */
function CreateLinkDialog({
  groupId,
  isOpen,
  onClose,
}: {
  groupId: string
  isOpen: boolean
  onClose: () => void
}) {
  const create = useCreateGroupInviteLink(groupId)
  const [form, setForm] = useState<LinkForm>(DEFAULT_LINK_FORM)
  const [errors, setErrors] = useState<{ validity?: string; uses?: string }>({})
  const amountId = useId()
  const unitId = useId()
  const usesId = useId()
  const validityErrorId = useId()
  const usesErrorId = useId()
  const close = () => {
    create.reset()
    setForm(DEFAULT_LINK_FORM)
    setErrors({})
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
        <DialogTitle>Vytvořit odkaz</DialogTitle>
        <DialogDescription>
          Ostatní odkazy platí dál. Kdo odkaz dostane, přidá se do skupiny bez schvalování.
        </DialogDescription>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            const parsed = parseLinkForm(form)
            if (!parsed.ok) {
              setErrors({ validity: parsed.validity, uses: parsed.uses })
              return
            }
            setErrors({})
            create.mutate(parsed.options, {
              onSuccess: () => {
                toast.success("Odkaz je připravený.")
                close()
              },
            })
          }}
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">Platnost</legend>
            <div className="flex gap-2">
              <div className="flex w-24 flex-col gap-1">
                <Label
                  htmlFor={amountId}
                  className="sr-only"
                >
                  Počet
                </Label>
                <Input
                  id={amountId}
                  inputMode="numeric"
                  value={form.amount}
                  onChange={(event) => setForm({ ...form, amount: event.target.value })}
                  aria-invalid={errors.validity ? true : undefined}
                  aria-describedby={errors.validity ? validityErrorId : undefined}
                  className="h-11"
                />
              </div>
              <Label
                htmlFor={unitId}
                className="sr-only"
              >
                Jednotka
              </Label>
              <Select
                value={form.unit}
                onValueChange={(unit) => setForm({ ...form, unit: unit as ValidityUnit })}
              >
                <SelectTrigger
                  id={unitId}
                  className="h-11 w-32 rounded-lg"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-lg border-card-border">
                  <SelectItem value="hours">hodin</SelectItem>
                  <SelectItem value="days">dní</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {errors.validity ? (
              <p
                id={validityErrorId}
                className="text-sm text-destructive"
              >
                {errors.validity}
              </p>
            ) : (
              <p className="text-caption text-muted-foreground">1 hodina až 14 dní</p>
            )}
          </fieldset>
          <div className="flex flex-col gap-2">
            <Label htmlFor={usesId}>Kolik lidí se přes odkaz přidá</Label>
            <Input
              id={usesId}
              inputMode="numeric"
              value={form.uses}
              onChange={(event) => setForm({ ...form, uses: event.target.value })}
              aria-invalid={errors.uses ? true : undefined}
              aria-describedby={errors.uses ? usesErrorId : undefined}
              className="h-11 w-24"
            />
            {errors.uses ? (
              <p
                id={usesErrorId}
                className="text-sm text-destructive"
              >
                {errors.uses}
              </p>
            ) : (
              <p className="text-caption text-muted-foreground">1 až 50 lidí</p>
            )}
          </div>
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
              type="button"
              variant="outline"
              disabled={create.isPending}
              onClick={close}
            >
              Zrušit
            </Button>
            <Button
              type="submit"
              disabled={create.isPending}
            >
              {create.isPending ? "Vytvářím…" : "Vytvořit odkaz"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function RevokeLinkDialog({
  groupId,
  link,
  onClose,
}: {
  groupId: string
  link: GroupInviteLink | null
  onClose: () => void
}) {
  const revoke = useRevokeGroupInviteLink(groupId)
  const close = () => {
    revoke.reset()
    onClose()
  }
  return (
    <Dialog
      open={link !== null}
      onOpenChange={(isNowOpen) => {
        if (!isNowOpen && !revoke.isPending) close()
      }}
    >
      <DialogContent className="border-card-border">
        <DialogTitle>Zneplatnit odkaz?</DialogTitle>
        <DialogDescription>
          Přes tenhle odkaz se už nikdo nepřidá. Kdo už je členem, zůstává. Ostatní odkazy a osobní
          pozvánky platí dál.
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
            disabled={revoke.isPending || link === null}
            onClick={() =>
              link &&
              revoke.mutate(link.id, {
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
