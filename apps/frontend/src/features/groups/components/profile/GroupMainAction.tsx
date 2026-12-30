import { Link } from "@tanstack/react-router"
import { Loader2 } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { BandButton } from "@/components/PageBand/BandButton"
import { RequestDialog } from "@/components/RequestDialog/RequestDialog"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { ShareGroupInviteButton } from "@/features/groups/components/management/ShareGroupInviteButton"
import { useJoinGroup } from "@/features/groups/hooks/useGroupMutations"
import type { MembershipState } from "@/features/groups/lib/membershipState"
import { showGroupError } from "@/features/groups/lib/showGroupError"

import { InvitedJoin } from "./InvitedJoin"
import { MainButton } from "./MainButton"

type GroupMainActionProps = {
  group: GroupDetail
  state: MembershipState
  isSignedIn: boolean
  /** Login's `from`, so a visitor who signs in to join comes back to the group. */
  signInFrom: string
  /** The public group's join button; „Přidat se ke skupině“ away from its page (A-05i). */
  joinLabel?: string
  /** An admin's invite code from the link: joining needs no request, no approval. */
  inviteCode?: string
  /** Beside the title on desktop: the band's lime button, not one as wide as its bar. */
  isInBand?: boolean
}

/** Whether the state has a main action, so an empty place for it isn't drawn. */
export const hasMainAction = (
  state: MembershipState,
  group: Pick<GroupDetail, "recruitingPaused">,
): boolean => {
  // paused: whoever a member invites couldn't join
  if (state === "member") return !group.recruitingPaused
  return !["inactive", "blocked", "paused", "pending"].includes(state)
}

/** The group page's one main button, by the viewer's relation to the group (`membershipState`). */
export function GroupMainAction({
  group,
  state,
  isSignedIn,
  signInFrom,
  joinLabel = "Přidat se",
  inviteCode,
  isInBand = false,
}: GroupMainActionProps) {
  const join = useJoinGroup(group.id)
  const ActionButton = isInBand ? BandButton : MainButton

  if (!hasMainAction(state, group)) return null

  switch (state) {
    case "invited":
      return inviteCode ? (
        <InvitedJoin
          code={inviteCode}
          isSignedIn={isSignedIn}
          as={ActionButton}
        />
      ) : null
    case "visitor":
      return (
        <ActionButton asChild>
          <Link
            to={ROUTES.login}
            search={{ from: signInFrom }}
          >
            {/* the same words as for a signed-in user (QA-A012): a closed group is a request */}
            {group.type === "closed" ? "Požádat o členství" : joinLabel}
          </Link>
        </ActionButton>
      )
    case "admin":
      return (
        <ActionButton asChild>
          <Link
            to="/skupiny/$groupId/sprava"
            params={{ groupId: group.id }}
          >
            Spravovat skupinu
          </Link>
        </ActionButton>
      )
    case "member":
      // what a member does next: bring someone along
      return (
        <ShareGroupInviteButton
          path={ROUTES.groupDetail.replace("$groupId", encodeURIComponent(group.id))}
          name={group.name}
          variant="default"
          className={isInBand ? "h-11 px-5 text-base font-semibold" : "h-11 grow"}
        />
      )
    case "request":
      return (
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
          <ActionButton disabled={join.isPending}>Požádat o členství</ActionButton>
        </RequestDialog>
      )
    default:
      return (
        <ActionButton
          disabled={join.isPending}
          // the promise, not `mutate`'s callback: a group that stopped recruiting meanwhile takes
          // this button off the page, and the callback with it
          onClick={() => void join.mutateAsync(undefined).catch(showGroupError)}
        >
          {join.isPending ? <Loader2 className="animate-spin" /> : null}
          {joinLabel}
        </ActionButton>
      )
  }
}
