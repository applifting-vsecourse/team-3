import type { ReactNode } from "react"

import { ROUTES } from "@/app/routes"
import { ActivityPhoto } from "@/components/ActivityPhoto/ActivityPhoto"
import type { BackLinkProps } from "@/components/BackLink/BackLink"
import { SubBar } from "@/components/PageBand/SubBar"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { photoOf } from "@/lib/image"
import { PAGE } from "@/lib/pageLayout"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { useMembershipState } from "@/features/groups/hooks/useMembershipState"
import { isPlainMember } from "@/features/groups/lib/membershipState"

import { BlockedGroupNotice } from "./BlockedGroupNotice"
import { GroupAbout } from "./GroupAbout"
import { GroupAdmins } from "./GroupAdmins"
import { GroupBand } from "./GroupBand"
import { GroupBandFacts } from "./GroupBandFacts"
import { GroupMainAction, hasMainAction } from "./GroupMainAction"
import { GroupMembershipAction } from "./GroupMembershipAction"
import { GroupMembershipNotice } from "./GroupMembershipNotice"
import { GroupMemberTag } from "./GroupMemberTag"
import { GroupSecondaryAction } from "./GroupSecondaryAction"

type GroupProfileProps = {
  group: GroupDetail
  isSignedIn: boolean
  /** Login's `from`, so a visitor who signs in to join comes back to the group. */
  signInFrom: string
  /** An admin's invite code from the link (#352): joining needs no approval. */
  inviteCode?: string
  /** The group's upcoming and past events (#70, A-08e); the page builds them. */
  events?: ReactNode
  /** „Podobné skupiny“ (#361): other groups of the same activity, last; the page builds it. */
  similar?: ReactNode
  /** The admins' announcements (#194, A-08e), only for members; the page builds them. */
  announcements?: ReactNode
  /**
   * „Nahlásit skupinu“ (#67): quiet, at the very bottom of the content as on the event's
   * detail (A-05r); the page decides who gets it.
   */
  report?: ReactNode
}

/** Back to the list of groups — the group page and its loading or error states. */
export const GROUPS_BACK: Omit<BackLinkProps, "isIconOnlyOnMobile"> = {
  to: ROUTES.groups,
  fallbackLabel: "Všechny skupiny",
  label: "Skupiny",
}

/**
 * The group page: everything about the group once, in the band – the
 * activity, the name, the type as an icon, the members, the locality and the rating. On desktop the
 * main action is in the band too; the right column says why there is none, then what the group is
 * and who runs it. A phone has the photo above the band and the action in a bar above the bottom
 * navigation.
 */
export function GroupProfile({
  group,
  isSignedIn,
  signInFrom,
  inviteCode,
  events,
  similar,
  announcements,
  report,
}: GroupProfileProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const state = useMembershipState(group, { isSignedIn, inviteCode })
  // blocked (#63): no events for them, and the page says why in their place
  const eventsOrNotice = state === "blocked" ? <BlockedGroupNotice /> : events
  const action = { group, isSignedIn, signInFrom, inviteCode }
  // its own photo (#77), or the activity's
  const photo = (
    <ActivityPhoto
      slug={group.activity.slug}
      photo={photoOf(group)}
    />
  )
  const band = (
    <GroupBand
      group={group}
      isActivityLinked
      action={
        isDesktop && hasMainAction(state, group) ? (
          <GroupMainAction
            {...action}
            state={state}
            isInBand
          />
        ) : undefined
      }
    >
      <GroupBandFacts group={group} />
      {/* N1: the member's state is a tag in the band, the action says only what to do */}
      {isPlainMember(group) ? <GroupMemberTag /> : null}
    </GroupBand>
  )

  if (isDesktop) {
    return (
      <>
        {band}
        <div className={PAGE}>
          <article className="grid grid-cols-[minmax(0,1fr)_minmax(0,20rem)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-12">
            <div className="flex flex-col gap-6">
              {photo}
              {announcements}
              {eventsOrNotice}
              {report}
            </div>
            <div className="flex flex-col gap-8">
              <GroupMembershipNotice
                group={group}
                state={state}
              />
              <GroupAbout description={group.description} />
              <GroupAdmins admins={group.admins} />
              <GroupSecondaryAction
                group={group}
                state={state}
              />
            </div>
          </article>
          {similar ? <div className="mt-12">{similar}</div> : null}
        </div>
      </>
    )
  }

  return (
    <>
      <SubBar
        back={GROUPS_BACK}
        label="Skupina"
      />
      {photo}
      {band}
      {/* the bar sticks over the similar groups too, so it lives in the wrapper, not the article */}
      <div className="flex flex-col gap-5 px-4 pt-5">
        <article className="flex flex-col gap-5">
          <GroupAbout description={group.description} />
          {announcements}
          {eventsOrNotice}
          <GroupAdmins admins={group.admins} />
          {report}
        </article>
        {/* outside the group's article: a screen reader doesn't take them for this group (review #637) */}
        {similar}
        {state === "blocked" ? null : (
          // Figma: Lišta s akcí — above the bottom navigation
          <div
            data-toast-clear
            className="sticky bottom-16 -mx-4 border-t border-border bg-background px-4 py-3"
          >
            <GroupMembershipAction {...action} />
          </div>
        )}
      </div>
    </>
  )
}
