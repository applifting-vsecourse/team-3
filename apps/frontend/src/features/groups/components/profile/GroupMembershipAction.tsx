import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Info, Loader2, Plus } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { RequestDialog } from "@/components/RequestDialog/RequestDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { personLabel } from "@/lib/person"

import { groupInviteLookupQueryOptions } from "@/features/groups/api/groupInviteQueryOptions"
import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { ShareGroupInviteButton } from "@/features/groups/components/management/ShareGroupInviteButton"
import { useJoinGroup, useLeaveGroup } from "@/features/groups/hooks/useGroupMutations"
import { showGroupError } from "@/features/groups/lib/showGroupError"

import { InactiveGroupNotice } from "./InactiveGroupNotice"
import { InvitedJoin } from "./InvitedJoin"
import { LeaveGroupButton } from "./LeaveGroupButton"
import { MainButton } from "./MainButton"
import { WithdrawRequestButton } from "./WithdrawRequestButton"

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
  // cached from the invite's page; not usable: the code leads nowhere (used up, expired)
  const invite = useQuery({
    ...groupInviteLookupQueryOptions(inviteCode ?? ""),
    enabled: Boolean(inviteCode),
  })

  if (group.status !== "active") return <InactiveGroupNotice />
  if (!hasMembershipAction(group)) return null

  // #352: invited by an admin — in at once, also instead of a request that waits, and while
  // the group recruits nobody else (#618, team 5. 12.): the admin invites on purpose. A code
  // that leads nowhere leaves the usual ways to join (review #631)
  if (inviteCode && invite.data?.isUsable !== false && membership?.status !== "active") {
    return (
      <InvitedJoin
        code={inviteCode}
        isSignedIn={isSignedIn}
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
          onConfirm={() => leave.mutate(undefined, { onError: showGroupError })}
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
              onError: showGroupError,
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
              showGroupError(error)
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
        onClick={() => join.mutate(undefined, { onError: showGroupError })}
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
