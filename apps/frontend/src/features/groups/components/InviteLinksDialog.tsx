import { useId, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Copy } from "lucide-react"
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

import { groupInviteLinksQueryOptions } from "@/features/groups/api/groupInviteQueryOptions"
import type { GroupInviteLink } from "@/features/groups/api/groupInviteSchemas"
import {
  useCreateGroupInviteLink,
  useRevokeGroupInviteLink,
} from "@/features/groups/hooks/useGroupInvite"
import { INVITE_REFRESH_MS, useNow } from "@/features/groups/hooks/useNow"
import {
  bySoonestExpiry,
  DEFAULT_LINK_FORM,
  inviteExpiryLine,
  inviteUseLine,
  parseLinkForm,
  type LinkForm,
  type ValidityUnit,
} from "@/features/groups/lib/groupInvite"

const copy = async (url: string) => {
  try {
    await navigator.clipboard.writeText(url)
    toast.success("Odkaz je zkopírovaný.")
  } catch {
    toast.error("Odkaz se nepodařilo zkopírovat.")
  }
}

/**
 * Figma D-07ld → D-07jd → D-07kd: the admins' links (soonest to expire first, refreshing while
 * open), creating one, and the one just created, ready to copy.
 */
export function InviteLinksDialog({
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
    refetchInterval: isOpen ? INVITE_REFRESH_MS : false,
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
