import { useEffect, useId, useState, type ComponentType } from "react"
import { useQuery } from "@tanstack/react-query"
import { ChevronDown, ChevronRight, Copy, Link2, Mail, Share, UserPlus, X } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { shareLink } from "@/components/ShareLinkButton/ShareLinkButton"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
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
import { cn } from "@/lib/utils"

import {
  groupEmailInvitesQueryOptions,
  groupInviteLinksQueryOptions,
} from "@/features/groups/api/groupInviteQueryOptions"
import type { GroupInviteLink } from "@/features/groups/api/groupInviteSchemas"
import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { groupInviteText } from "@/features/groups/components/ShareGroupInviteButton"
import {
  useCreateGroupInviteLink,
  useRevokeGroupEmailInvite,
  useRevokeGroupInviteLink,
  useSendGroupInviteEmail,
} from "@/features/groups/hooks/useGroupInvite"
import {
  bySoonestExpiry,
  DEFAULT_LINK_FORM,
  inviteExpiryLine,
  inviteUseLine,
  inviteValidUntil,
  parseLinkForm,
  type LinkForm,
  type ValidityUnit,
} from "@/features/groups/lib/groupInvite"

/** How often an open list refreshes, so a link that expires leaves it and countdowns move. */
const REFRESH_MS = 30_000

const copy = async (url: string) => {
  try {
    await navigator.clipboard.writeText(url)
    toast.success("Odkaz je zkopírovaný.")
  } catch {
    toast.error("Odkaz se nepodařilo zkopírovat.")
  }
}

/** The current time, moving every 30 s while `isActive`: countdowns and expired links. */
function useNow(isActive: boolean): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    if (!isActive) return
    const timer = setInterval(() => setNow(new Date()), REFRESH_MS)
    return () => clearInterval(timer)
  }, [isActive])
  return now
}

/**
 * „Pozvat do skupiny“ in the group's management (#352, Figma D-07h, D-07hd, D-07h1, D-07hd1): one
 * disclosure in place of „Sdílet pozvánku“, which would read the same as the new invites (team
 * 5. 12.). It opens three ways, each with its one-line difference — whether the admins approve:
 *
 * - „Sdílet stránku skupiny“: the share sheet or a copied link to the group's page, as before;
 *   gone while the group recruits nobody (#606), as nobody could join from there;
 * - „Odkaz bez schvalování“: the admins' links (D-07ld), anyone with one joins at once;
 * - „Osobní pozvánka e-mailem“: one address, once (D-07id).
 *
 * The lists live in the dialogs, not on the page. The admin alone in the group,
 * whose next step this is (`isOpenByDefault`).
 */
export function GroupInviteMenu({
  group,
  isOpenByDefault = false,
}: {
  group: GroupDetail
  isOpenByDefault?: boolean
}) {
  const [isOpen, setIsOpen] = useState(isOpenByDefault)
  const [dialog, setDialog] = useState<"links" | "email" | null>(null)
  const links = useQuery(groupInviteLinksQueryOptions(group.id))
  const emails = useQuery(groupEmailInvitesQueryOptions(group.id))
  const now = useNow(true)
  const activeLinks = (links.data ?? []).filter((link) => link.expiresAt > now)
  const pagePath = ROUTES.groupDetail.replace("$groupId", encodeURIComponent(group.id))

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      className="flex flex-col"
    >
      <CollapsibleTrigger asChild>
        <Button
          variant="outline"
          size="lg"
          className="h-11 w-full justify-start"
        >
          <UserPlus />
          <span className="flex-1 text-left">Pozvat do skupiny</span>
          <ChevronDown
            aria-hidden
            className={cn("transition-transform", isOpen && "rotate-180")}
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="flex flex-col pt-1 pl-4">
          {group.recruitingPaused ? null : (
            <InviteOption
              icon={Share}
              label="Sdílet stránku skupiny"
              description={
                group.type === "closed"
                  ? "Pozvaný požádá o členství a ty ho schválíš."
                  : "Pozvaný se přidá sám."
              }
              onSelect={() =>
                void shareLink({
                  path: pagePath,
                  title: group.name,
                  text: groupInviteText(group.name),
                  shouldUseShareSheet: true,
                })
              }
            />
          )}
          <InviteOption
            icon={Link2}
            label="Odkaz bez schvalování"
            description="Přidá se kdokoli s odkazem – na omezenou dobu a počet lidí."
            count={activeLinks.length > 0 ? `${activeLinks.length} aktivní` : undefined}
            onSelect={() => setDialog("links")}
          />
          <InviteOption
            icon={Mail}
            label="Osobní pozvánka e-mailem"
            description="Bez schvalování, jen pro jednu adresu."
            count={emails.data && emails.data.length > 0 ? `${emails.data.length} čeká` : undefined}
            onSelect={() => setDialog("email")}
          />
        </ul>
      </CollapsibleContent>
      <LinksDialog
        groupId={group.id}
        isOpen={dialog === "links"}
        onClose={() => setDialog(null)}
      />
      <EmailDialog
        groupId={group.id}
        isOpen={dialog === "email"}
        onClose={() => setDialog(null)}
      />
    </Collapsible>
  )
}

/** One way to invite: icon, name, the one sentence of difference, how many wait, the arrow. */
function InviteOption({
  icon: Icon,
  label,
  description,
  count,
  onSelect,
}: {
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  label: string
  description: string
  count?: string
  onSelect: () => void
}) {
  return (
    <li>
      <Button
        variant="ghost"
        className="h-auto min-h-12 w-full justify-start gap-3 px-2 py-2 text-left whitespace-normal"
        onClick={onSelect}
      >
        <Icon
          aria-hidden
          className="size-5 shrink-0"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{label}</span>
          <span className="text-caption font-normal text-muted-foreground">{description}</span>
        </span>
        {count ? (
          <span className="shrink-0 text-caption font-normal text-muted-foreground">{count}</span>
        ) : null}
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0"
        />
      </Button>
    </li>
  )
}

/**
 * Figma D-07ld → D-07jd → D-07kd: the admins' links (soonest to expire first, refreshing while
 * open), creating one, and the one just created, ready to copy.
 */
function LinksDialog({
  groupId,
  isOpen,
  onClose,
}: {
  groupId: string
  isOpen: boolean
  onClose: () => void
}) {
  const [view, setView] = useState<
    { kind: "list" } | { kind: "create" } | { kind: "ready"; link: GroupInviteLink }
  >({ kind: "list" })
  const [revoking, setRevoking] = useState<GroupInviteLink | null>(null)
  const links = useQuery({
    ...groupInviteLinksQueryOptions(groupId),
    refetchInterval: isOpen ? REFRESH_MS : false,
  })
  const now = useNow(isOpen)
  const close = () => {
    setView({ kind: "list" })
    onClose()
  }

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(isNowOpen) => {
          if (!isNowOpen) close()
        }}
      >
        <DialogContent className="border-card-border">
          {view.kind === "create" ? (
            <CreateLinkForm
              groupId={groupId}
              onBack={() => setView({ kind: "list" })}
              onCreated={(link) => setView({ kind: "ready", link })}
            />
          ) : view.kind === "ready" ? (
            <ReadyLink
              link={view.link}
              now={now}
              onDone={() => setView({ kind: "list" })}
            />
          ) : (
            <>
              <DialogTitle>Odkaz bez schvalování</DialogTitle>
              <DialogDescription>
                Kdo odkaz dostane, je rovnou členem – i když mu ho někdo přepošle. Proto platí jen
                omezenou dobu a pro omezený počet lidí. Odkazy vytvářejí a ruší všichni správci.
              </DialogDescription>
              {links.error ? (
                <p
                  role="alert"
                  className="text-sm"
                >
                  Odkazy se nepodařilo načíst.
                </p>
              ) : links.isPending ? (
                <Skeleton
                  role="status"
                  aria-label="Načítám odkazy"
                  className="h-10 w-full"
                />
              ) : (
                <LinkList
                  links={bySoonestExpiry(links.data.filter((link) => link.expiresAt > now))}
                  now={now}
                  onRevoke={setRevoking}
                />
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={close}
                >
                  Zavřít
                </Button>
                <Button onClick={() => setView({ kind: "create" })}>Vytvořit odkaz</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      <RevokeLinkDialog
        groupId={groupId}
        link={revoking}
        onClose={() => setRevoking(null)}
      />
    </>
  )
}

function LinkList({
  links,
  now,
  onRevoke,
}: {
  links: GroupInviteLink[]
  now: Date
  onRevoke: (link: GroupInviteLink) => void
}) {
  if (links.length === 0) {
    return <p className="text-body text-muted-foreground">Zatím tu není žádný aktivní odkaz.</p>
  }
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-semibold">Aktivní odkazy ({links.length})</p>
      <ul className="max-h-[50vh] overflow-y-auto">
        {links.map((link) => (
          <LinkRow
            key={link.id}
            link={link}
            now={now}
            onRevoke={() => onRevoke(link)}
          />
        ))}
      </ul>
    </div>
  )
}

/** One link: whose, until when (a countdown in its last day), how full; copy; revoke. */
function LinkRow({
  link,
  now,
  onRevoke,
}: {
  link: GroupInviteLink
  now: Date
  onRevoke: () => void
}) {
  const inputId = useId()
  const owner = link.createdBy?.nickname ?? "Bývalý správce"
  const expiry = inviteExpiryLine(link.expiresAt, now)
  return (
    <li className="flex flex-col gap-2 border-b border-border py-3">
      <Label
        htmlFor={inputId}
        className="font-normal"
      >
        {owner} · {expiry} · {inviteUseLine(link.useCount, link.maxUses)}
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id={inputId}
          readOnly
          value={link.url}
          onFocus={(event) => event.currentTarget.select()}
          className="h-10 min-w-0 flex-1 basis-40"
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
          aria-label={`Zneplatnit odkaz: ${owner}, ${expiry}`}
          onClick={onRevoke}
        >
          Zneplatnit
        </Button>
      </div>
    </li>
  )
}

/** Figma D-07jd: how long (a number and hours or days) and how many people, checked as the API. */
function CreateLinkForm({
  groupId,
  onBack,
  onCreated,
}: {
  groupId: string
  onBack: () => void
  onCreated: (link: GroupInviteLink) => void
}) {
  const create = useCreateGroupInviteLink(groupId)
  const [form, setForm] = useState<LinkForm>(DEFAULT_LINK_FORM)
  const [errors, setErrors] = useState<{ validity?: string; uses?: string }>({})
  const amountId = useId()
  const unitId = useId()
  const usesId = useId()
  const validityErrorId = useId()
  const usesErrorId = useId()

  return (
    <>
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
          create.mutate(parsed.options, { onSuccess: onCreated })
        }}
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-end gap-2">
            <div className="flex w-28 flex-col gap-2">
              <Label htmlFor={amountId}>Platnost</Label>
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
            <div className="flex w-32 flex-col gap-2">
              <Label htmlFor={unitId}>Jednotka</Label>
              <Select
                value={form.unit}
                onValueChange={(unit) => setForm({ ...form, unit: unit as ValidityUnit })}
              >
                <SelectTrigger
                  id={unitId}
                  className="h-11 w-full rounded-lg"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-lg border-card-border">
                  <SelectItem value="hours">hodin</SelectItem>
                  <SelectItem value="days">dní</SelectItem>
                </SelectContent>
              </Select>
            </div>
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
        </div>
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
            onClick={onBack}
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
    </>
  )
}

/** Figma D-07kd: the link just created, to copy into the group's chat. */
function ReadyLink({
  link,
  now,
  onDone,
}: {
  link: GroupInviteLink
  now: Date
  onDone: () => void
}) {
  const inputId = useId()
  const expiry = inviteExpiryLine(link.expiresAt, now)
  return (
    <>
      <DialogTitle>Odkaz je připravený</DialogTitle>
      <DialogDescription>
        Pošli ho do chatu skupiny. {expiry} a přidá se přes něj nejvýš{" "}
        {link.maxUses === 1 ? "1 člověk" : `${link.maxUses} lidí`}.
      </DialogDescription>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-2">
          <Label htmlFor={inputId}>Odkaz s pozvánkou</Label>
          <Input
            id={inputId}
            readOnly
            value={link.url}
            onFocus={(event) => event.currentTarget.select()}
            className="h-11"
          />
        </div>
        <Button
          variant="outline"
          size="lg"
          className="h-11"
          onClick={() => void copy(link.url)}
        >
          <Copy /> Kopírovat
        </Button>
      </div>
      <DialogFooter>
        <Button onClick={onDone}>Hotovo</Button>
      </DialogFooter>
    </>
  )
}

/** Figma D-07md: one link goes, the others stay. */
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
  const owner = link?.createdBy?.nickname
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
          {owner
            ? `Přes odkaz od ${owner} se už nikdo nepřidá.`
            : "Přes odkaz se už nikdo nepřidá."}{" "}
          Kdo už je členem, zůstává. Ostatní odkazy a osobní pozvánky platí dál.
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

/** Figma D-07id: the address and „Poslat“, then the invites that still wait, each revocable. */
function EmailDialog({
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
          Pozvaný je rovnou členem bez schvalování, ale jen on: pozvánka platí pro jednu adresu, 14
          dní a jde použít jednou. Funguje i pro někoho, kdo ještě nemá účet.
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
