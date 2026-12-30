import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { useMembershipState } from "@/features/groups/hooks/useMembershipState"
import { membershipHint } from "@/features/groups/lib/membershipState"

import { GroupMainAction } from "./GroupMainAction"
import { GroupMembershipNotice } from "./GroupMembershipNotice"
import { GroupSecondaryAction } from "./GroupSecondaryAction"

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

/**
 * Everything the viewer can do about their membership in one block (Figma: A-08 · Stavy tlačítka
 * skupiny, B-053): a phone's bar on the group's page and the way in from a members-only event.
 * The group's page on desktop puts the same parts in the band and the right column instead.
 */
export function GroupMembershipAction({
  group,
  isSignedIn,
  signInFrom,
  joinLabel,
  inviteCode,
}: GroupMembershipActionProps) {
  const state = useMembershipState(group, { isSignedIn, inviteCode })
  if (state === "blocked") return null
  if (state === "inactive" || state === "paused" || state === "pending") {
    return (
      <GroupMembershipNotice
        group={group}
        state={state}
      />
    )
  }

  const main = (
    <GroupMainAction
      group={group}
      state={state}
      isSignedIn={isSignedIn}
      signInFrom={signInFrom}
      joinLabel={joinLabel}
      inviteCode={inviteCode}
    />
  )
  const secondary = (
    <GroupSecondaryAction
      group={group}
      state={state}
    />
  )
  if (state === "member") {
    // one row: under 410 px „Odejít“ is its icon alone, the primary takes the rest and wraps
    // below where it still doesn't fit (review #578, #626)
    return (
      <div className="flex flex-wrap items-center gap-2">
        {secondary}
        {main}
      </div>
    )
  }
  const hint = membershipHint(state, group.type)
  return (
    <div className="flex flex-col gap-2">
      {main}
      {secondary}
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

/**
 * Whether the action bar has anything to show, so it isn't drawn empty: a
 * deactivated group shows its notice; a block (#63) leaves nothing.
 */
export const hasMembershipAction = (group: GroupDetail): boolean =>
  group.status !== "active" || group.viewerMembership?.status !== "blocked"
