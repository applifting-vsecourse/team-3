import { useState, type ComponentProps } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Info, Loader2, LogOut, Plus, X } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { RequestDialog } from "@/components/RequestDialog/RequestDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { personLabel } from "@/lib/person"

import { groupInviteLookupQueryOptions } from "@/features/groups/api/groupInviteQueryOptions"
import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { InactiveGroupNotice } from "@/features/groups/components/InactiveGroupNotice"
import { ShareGroupInviteButton } from "@/features/groups/components/ShareGroupInviteButton"
import { useAcceptGroupInvite } from "@/features/groups/hooks/useGroupInvite"
import { useJoinGroup, useLeaveGroup } from "@/features/groups/hooks/useGroupMutations"
import { groupInvitePath } from "@/features/groups/lib/groupInvite"

type GroupMembershipActionProps = {
  group: GroupDetail
  isSignedIn: boolean
  /** Login's `from`, so a visitor who signs in to join comes back to the group. */
  signInFrom: string
  /** The public group's join button; „Přidat se ke skupině“ away from its page (A-05i). */
  joinLabel?: string
  /** An admin's invite code from the link (#352): joining needs no request, no approval. */
  inviteCode?: string
}

const showError = (error: Error) => toast.error(error.message)

const NOT_RECRUITING = "Skupina teď nenabírá nové členy"

/**
 * The one main action of the group page, by the viewer's relation to the
 * group (Figma: A-08 · Stavy tlačítka skupiny, B-053). A deactivated group
 * only says so (#54); a block (#63) offers nothing; a group that paused
 * recruiting (#606) says so to whoever is neither in nor waiting.
 */
export function GroupMembershipAction({
  group,
  isSignedIn,
  signInFrom,
  joinLabel = "Přidat se",
  inviteCode,
}: GroupMembershipActionProps) {
  const join = useJoinGroup(group.id)
  const leave = useLeaveGroup(group.id)
  const membership = group.viewerMembership
  // cached from the invite's page; null: the code leads nowhere (expired, used up, revoked)
  const invite = useQuery({
    ...groupInviteLookupQueryOptions(inviteCode ?? ""),
    enabled: Boolean(inviteCode),
  })

  if (group.status !== "active") return <InactiveGroupNotice />
  if (!hasMembershipAction(group)) return null

  // #352: invited by an admin — in at once, also instead of a request that waits, and while
  // the group recruits nobody else (#618, team 5. 12.): the admin invites on purpose. A code
  // that leads nowhere leaves the usual ways to join (review #631)
  if (inviteCode && invite.data !== null && membership?.status !== "active") {
    return (
      <InvitedJoin
        code={inviteCode}
        isSignedIn={isSignedIn}
        isPersonal={invite.data?.kind === "email"}
      />
    )
  }

  if (group.recruitingPaused && !membership) {
    return (
      <Alert variant="neutral">
        <Info aria-hidden />
        <AlertTitle>{NOT_RECRUITING}</AlertTitle>
      </Alert>
    )
  }

  if (!isSignedIn) {
    // the same words as for a signed-in user (QA-A012): a closed group is a request, not a place
    const isClosed = group.type === "closed"
    return (
      <div className="flex flex-col gap-2">
        <MainButton asChild>
          <Link
            to={ROUTES.login}
            search={{ from: signInFrom }}
          >
            {isClosed ? "Požádat o členství" : joinLabel}
          </Link>
        </MainButton>
        <p className="text-sm text-muted-foreground">
          {isClosed
            ? "Správce žádost schválí. Po přihlášení tě vrátíme sem."
            : "Po přihlášení nebo registraci tě vrátíme sem."}
        </p>
      </div>
    )
  }

  if (membership?.status === "active" && membership.role === "admin") {
    return (
      <div className="flex flex-col gap-2">
        <MainButton asChild>
          <Link
            to="/skupiny/$groupId/sprava"
            params={{ groupId: group.id }}
          >
            Spravovat skupinu
          </Link>
        </MainButton>
        {/* Figma D-01g: only admins create the group's events (#70) */}
        <Button
          asChild
          variant="outline"
          size="lg"
        >
          <Link
            to="/skupiny/$groupId/akce/nova"
            params={{ groupId: group.id }}
          >
            <Plus aria-hidden />
            Založit akci skupiny
          </Link>
        </Button>
      </div>
    )
  }

  if (membership?.status === "active") {
    // #469, N1: leaving as a quiet secondary behind a confirmation, and the primary for what a
    // member does next: bring someone along; „Jsi členem“ is the band's tag (GroupProfile). On a
    // phone one row — under 410 px „Odejít“ is its icon alone, the primary takes the rest and
    // wraps below where it still doesn't fit (review #578, #626); in the desktop panel the
    // primary first, „Odejít ze skupiny“ quietly under it (Figma A-08e, A-08ed)
    return (
      <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-stretch">
        <LeaveGroupButton
          isRecruitingPaused={group.recruitingPaused === true}
          isPending={leave.isPending}
          onConfirm={() => leave.mutate(undefined, { onError: showError })}
        />
        {/* paused (#606): the invited couldn't join */}
        {group.recruitingPaused ? null : (
          <ShareGroupInviteButton
            path={ROUTES.groupDetail.replace("$groupId", encodeURIComponent(group.id))}
            name={group.name}
            variant="default"
            className="h-11 grow md:grow-0"
          />
        )}
      </div>
    )
  }

  if (membership?.status === "pending") {
    return (
      <div className="flex flex-col gap-2">
        {/* appears in place of the closed dialog's button, with no toast: read out (QA-A174) */}
        <Alert
          variant="info"
          role="status"
        >
          <Info aria-hidden />
          <AlertTitle>Žádost čeká na schválení</AlertTitle>
          <AlertDescription>{approverSentence(group.admins)}</AlertDescription>
        </Alert>
        {/* a mistaken or reconsidered request is withdrawn before an admin decides */}
        <WithdrawRequestButton
          isRecruitingPaused={group.recruitingPaused === true}
          isPending={leave.isPending}
          onConfirm={() =>
            leave.mutate(undefined, {
              onSuccess: () => toast.success("Žádost je stažená"),
              onError: showError,
            })
          }
        />
      </div>
    )
  }

  if (group.type === "closed") {
    return (
      <div className="flex flex-col gap-2">
        {/* Figma A-08a / A-08ad: a request with an optional message for the admins (#175) */}
        <RequestDialog
          title="Požádat o členství?"
          description={`${group.name}. Správce žádost schválí nebo zamítne, do té doby ji můžeš stáhnout.`}
          label="Zpráva pro správce (nepovinné)"
          isPending={join.isPending}
          onSend={(message) =>
            join.mutateAsync(message).catch((error: Error) => {
              showError(error)
              throw error
            })
          }
        >
          <MainButton disabled={join.isPending}>Požádat o členství</MainButton>
        </RequestDialog>
        <p className="text-sm text-muted-foreground">Správce žádost schválí nebo zamítne.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <MainButton
        disabled={join.isPending}
        onClick={() => join.mutate(undefined, { onError: showError })}
      >
        {join.isPending ? <Loader2 className="animate-spin" /> : null}
        {joinLabel}
      </MainButton>
    </div>
  )
}

/**
 * Whether the action bar has anything to show, so it isn't drawn empty: a
 * deactivated group shows its notice; a block (#63) leaves nothing.
 */
export const hasMembershipAction = (group: GroupDetail): boolean =>
  group.status !== "active" || group.viewerMembership?.status !== "blocked"

/**
 * Figma: „Správce Tomáš Dvořák ji schválí nebo zamítne.“ — reworded without
 * „Správce“ before the name, which reads wrong for „Lucie Svobodová“; the
 * app doesn't know anyone's gender.
 */
function approverSentence(admins: GroupDetail["admins"]): string {
  const [only] = admins
  return admins.length === 1 && only
    ? `Schválí nebo zamítne ji ${personLabel(only)}.`
    : "Schválí nebo zamítne ji správa skupiny."
}

/**
 * „Přidat se do skupiny“ with an admin's invite (#352): no request, no approval. A visitor goes
 * through signing in or up and back to the invite link, which then adds them (#37).
 */
function InvitedJoin({
  code,
  isSignedIn,
  isPersonal,
}: {
  code: string
  isSignedIn: boolean
  /** A personal invite says whose account it needs. */
  isPersonal: boolean
}) {
  const accept = useAcceptGroupInvite(code)
  return (
    <div className="flex flex-col gap-2">
      {isSignedIn ? (
        <MainButton
          disabled={accept.isPending}
          onClick={() =>
            accept.mutate(undefined, {
              onSuccess: () => toast.success("Jsi členem skupiny."),
              onError: showError,
            })
          }
        >
          {accept.isPending ? <Loader2 className="animate-spin" /> : null}
          Přidat se do skupiny
        </MainButton>
      ) : (
        <MainButton asChild>
          <Link
            to={ROUTES.login}
            search={{ from: groupInvitePath(code) }}
          >
            Přidat se do skupiny
          </Link>
        </MainButton>
      )}
      <p className="text-sm text-muted-foreground">
        {isPersonal
          ? "Máš osobní pozvánku od správce, přidáš se bez schvalování. Přihlas se nebo se zaregistruj s adresou, na kterou přišla."
          : "Máš pozvánku od správce, přidáš se bez schvalování."}
      </p>
    </div>
  )
}

function MainButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      size="lg"
      className="h-11 w-full"
      {...props}
    />
  )
}

/**
 * „Stáhnout žádost“, worded like withdrawing a request to join an event
 * (Figma A-05b) and confirmed the same way, so a stray tap doesn't drop it.
 */
function WithdrawRequestButton({
  isRecruitingPaused,
  isPending,
  onConfirm,
}: {
  /** Paused (#606): a withdrawn request can't be sent again for now. */
  isRecruitingPaused: boolean
  isPending: boolean
  onConfirm: () => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="lg"
          className="h-11 w-full"
          // a second confirmation while the first is on its way would only fail
          disabled={isPending}
        >
          {isPending ? <Loader2 className="animate-spin" /> : <X />}
          Stáhnout žádost
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Stáhnout žádost o členství?</DialogTitle>
          <DialogDescription>
            Správce ji pak už nebude moct schválit.{" "}
            {isRecruitingPaused
              ? "Skupina teď nenabírá, takže o členství zatím nepůjde požádat znovu."
              : "O členství půjde kdykoli požádat znovu."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Zpět</Button>
          </DialogClose>
          <Button
            disabled={isPending}
            onClick={() => {
              onConfirm()
              setIsOpen(false)
            }}
          >
            Stáhnout žádost
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * „Odejít“ beside the member's status (#469): a quiet button, confirmed first, as withdrawing a
 * request is. The dialog says what leaving takes with it, the places on the group's members-only
 * events (#266) — the sentence the bar used to carry under the button.
 */
function LeaveGroupButton({
  isPending,
  isRecruitingPaused,
  onConfirm,
}: {
  isPending: boolean
  /** Paused (#606): whoever leaves can't come back until it recruits again (QA-A099). */
  isRecruitingPaused: boolean
  onConfirm: () => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          // DESIGN › Accessibility: a 40 px target on a phone
          className="h-11 px-3 max-[409px]:w-11 md:order-last md:self-center"
          aria-label="Odejít ze skupiny"
          disabled={isPending}
        >
          {isPending ? <Loader2 className="animate-spin" /> : <LogOut />}
          <span className="max-[409px]:sr-only">
            Odejít<span className="max-md:hidden"> ze skupiny</span>
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Odejít ze skupiny?</DialogTitle>
          <DialogDescription>
            Odchodem se odhlásíš i z nadcházejících akcí skupiny jen pro členy a zruší se tvoje
            čekající žádosti na ně.
            {isRecruitingPaused
              ? " Skupina teď nenabírá, takže se vrátíš jen na pozvánku od správce, nebo až nábor zase otevře."
              : null}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Zpět</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={isPending}
            onClick={() => {
              onConfirm()
              setIsOpen(false)
            }}
          >
            Odejít ze skupiny
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
