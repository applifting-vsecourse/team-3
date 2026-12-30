import { useQuery } from "@tanstack/react-query"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Pencil, Plus } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { ACTION_ROW_CLASS, ActionRowContent } from "@/components/ActionRow/ActionRow"
import { ActivityPhoto } from "@/components/ActivityPhoto/ActivityPhoto"
import { BackLink } from "@/components/BackLink/BackLink"
import { DestructiveSection } from "@/components/DestructiveSection/DestructiveSection"
import { ManagementSteps } from "@/components/ManagementSteps/ManagementSteps"
import { BandActivity } from "@/components/PageBand/BandActivity"
import { BandButton } from "@/components/PageBand/BandButton"
import { PageBand } from "@/components/PageBand/PageBand"
import { SubBar } from "@/components/PageBand/SubBar"
import { Seo } from "@/components/Seo"
import { Button } from "@/components/ui/button"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import { photoOf } from "@/lib/image"
import { PAGE } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { useSession } from "@/features/auth/hooks/useSession"
import {
  groupMembersQueryOptions,
  groupQueryOptions,
} from "@/features/groups/api/groupsQueryOptions"
import { CatalogState } from "@/features/groups/components/form/CatalogState"
import { AdminOnlyNotice } from "@/features/groups/components/management/AdminOnlyNotice"
import { DeactivateGroupButton } from "@/features/groups/components/management/DeactivateGroupButton"
import { GroupInviteMenu } from "@/features/groups/components/management/GroupInviteMenu"
import { GroupManagement } from "@/features/groups/components/management/GroupManagement"
import { RecruitingPauseSwitch } from "@/features/groups/components/management/RecruitingPauseSwitch"
import { SendAnnouncementButton } from "@/features/groups/components/management/SendAnnouncementButton"
import { GroupFacts } from "@/features/groups/components/profile/GroupSummary"
import { InactiveGroupNotice } from "@/features/groups/components/profile/InactiveGroupNotice"
import { useOpenSavedGroup } from "@/features/groups/hooks/useOpenSavedGroup"
import { GROUP_TYPE_FOR_ADMIN, groupBandLine } from "@/features/groups/lib/formatGroup"
import { groupEmptySteps, groupNextStep } from "@/features/groups/lib/manageGroup"

export const Route = createFileRoute("/_ProtectedPages/skupiny/$groupId/sprava")({
  component: ManageGroupPage,
})

/**
 * Figma D-07 (mobile) and D-07d (desktop), the admin's entry from the group
 * page: requests and members (#46), editing and deactivation (#54). A
 * deactivated group is read-only, so its management is closed.
 *
 * Laid out as the group page (N39, A-08, A-08d): the band with the activity, the name, one line
 * ending „Spravuješ ty“ and „Upravit skupinu“ beside the title — on a phone under the bar
 * „Správa skupiny“ and the photo. Then one next step (#371) — decide the waiting requests,
 * invite people while the admin is alone, or write to the members — and the lists; the group's
 * facts and its other actions as rows in a panel on the right (under the lists on a phone), and
 * „Deaktivovat skupinu“ alone at the bottom. One tree for a phone and desktop, only CSS
 * rearranges it, so an open dialog survives crossing 768 px (#316).
 */
function ManageGroupPage() {
  const { groupId } = Route.useParams()
  const session = useSession()
  const user = session.user
  // undefined while the session loads; a failed check counts as a visitor
  const viewerId = session.isPending ? undefined : (user?.id ?? null)
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const groupQuery = useQuery(groupQueryOptions(groupId, viewerId))
  const group = groupQuery.data
  const isGroupPending = groupQuery.isPending
  const isAdmin =
    group?.viewerMembership?.role === "admin" && group.viewerMembership.status === "active"
  const openSavedGroup = useOpenSavedGroup()
  const isManaging = group?.status === "active" && isAdmin
  // the same query as the lists below: one request, shared from the cache
  const membersQuery = useQuery({ ...groupMembersQueryOptions(groupId), enabled: isManaging })
  // one source for who is in: the members list, the group's count until it loads (review #382)
  const memberCount = membersQuery.data?.members.length ?? group?.memberCount ?? 0
  const nextStep = membersQuery.data
    ? groupNextStep(
        membersQuery.data.requests.length,
        membersQuery.data.members.length,
        group?.recruitingPaused,
      )
    : null
  const back = {
    to: "/skupiny/$groupId",
    params: { groupId },
    fallbackLabel: "Stránka skupiny",
  } as const
  // the band's one action (N39): an outline button on desktop, its pencil alone on a phone
  const edit = (
    <BandButton
      asChild
      variant="outline"
      // a fill, so the motif's lime ring doesn't run through the label
      className="bg-hero max-md:size-11 max-md:px-0"
    >
      <Link
        to="/skupiny/$groupId/upravit"
        params={{ groupId }}
      >
        <Pencil />
        <span className="max-md:sr-only">Upravit skupinu</span>
      </Link>
    </BandButton>
  )
  const onDeactivated = () => {
    toast.success("Skupina je deaktivovaná")
    // replace, as after founding and editing (#187): „Zpět“ on the group page must not
    // lead back to the management of a group that is no longer active (#242)
    openSavedGroup(groupId)
  }

  return (
    <>
      <Seo title="Správa skupiny" />
      {/* PO 26. 11.: while loading a phone has the bar the page will have (no header jump) */}
      {isGroupPending && !isDesktop && !isManaging ? (
        <SubBar
          back={back}
          label="Správa skupiny"
          isHeading
        />
      ) : null}
      {isManaging ? (
        <>
          {isDesktop ? null : (
            <>
              <SubBar
                back={back}
                label="Správa skupiny"
              />
              <ActivityPhoto
                slug={group.activity.slug}
                photo={photoOf(group)}
              />
            </>
          )}
          <PageBand
            variant="detail"
            // the group's name is the title (N27, D-07d)
            breadcrumbs={[{ label: "Skupiny", to: ROUTES.groups }]}
            title={group.name}
            eyebrow={<BandActivity activity={group.activity} />}
            // Figma D-07d: „Neveřejná skupina · Praha 9 · 5 členů · Spravuješ ty“
            description={isDesktop ? `${groupBandLine(group)} · Spravuješ ty` : undefined}
            action={edit}
          >
            {/* a phone keeps the line in the band too, as the group page (A-08, D-07) */}
            {isDesktop ? null : (
              <p className="text-body text-on-hero-muted">{`${groupBandLine(group)} · Spravuješ ty`}</p>
            )}
          </PageBand>
        </>
      ) : null}
      <div className={cn(PAGE, "gap-4")}>
        {isManaging || (isGroupPending && !isDesktop) ? null : <BackLink {...back} />}
        {group !== undefined && group.status !== "active" ? (
          <InactiveGroupNotice />
        ) : group && !isAdmin ? (
          <AdminOnlyNotice
            groupId={groupId}
            title="Správa skupiny"
          />
        ) : group ? (
          // D-07d (N39): the photo, the next step, the lists and „Deaktivovat“ on the left, the
          // panel with the facts and the other actions on the right; a phone stacks them in
          // this order, the panel after the lists
          <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] md:grid-rows-[auto_auto_1fr] md:gap-x-8 md:gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-x-12">
            <div className="hidden md:block">
              <ActivityPhoto
                slug={group.activity.slug}
                photo={photoOf(group)}
              />
            </div>
            <div className="flex flex-col gap-6">
              {nextStep ? (
                <div className="flex flex-col gap-3">
                  <p>{nextStep.text}</p>
                  {nextStep.action === "invite" ? (
                    // #352: alone in the group, inviting is what comes next; closed until asked
                    <GroupInviteMenu group={group} />
                  ) : nextStep.action === "write" && viewerId ? (
                    <SendAnnouncementButton
                      groupId={groupId}
                      viewerId={viewerId}
                      memberCount={memberCount}
                      variant="default"
                      className="w-full md:w-auto md:self-start"
                    />
                  ) : null}
                </div>
              ) : null}
              <GroupManagement
                groupId={groupId}
                isRecruitingPaused={group.recruitingPaused}
                aloneNextStep={
                  // #352: no „Odkaz na skupinu“ here — inviting lives in „Pozvat do skupiny“ alone,
                  // so sharing the page and the invites without approval don't read alike;
                  // paused (#606): no steps about how people join, the next step says why
                  group.recruitingPaused ? null : (
                    <ManagementSteps steps={groupEmptySteps(group.type)} />
                  )
                }
              />
            </div>
            {/* Figma D-07d: Panel skupiny — the facts and the actions as rows; on a phone no
                frame, the band's line has the facts (D-07) */}
            <section
              aria-label="Skupina a její akce"
              className="flex flex-col gap-4 md:col-start-2 md:row-span-3 md:row-start-1 md:rounded-2xl md:border md:border-card-border md:bg-card md:p-6 md:text-card-foreground"
            >
              <div className="hidden md:block">
                <GroupFacts
                  group={{ ...group, memberCount }}
                  typeLabels={GROUP_TYPE_FOR_ADMIN}
                />
              </div>
              {/* until the members are here the rows are unknown: no row appears only to move
                  away (review #382) */}
              <div className="flex flex-col">
                {/* Figma D-07, D-07d: „Napsat členům“ opens D-08 (#194), unless it is the next step */}
                {viewerId && nextStep && nextStep.action !== "write" && memberCount > 1 ? (
                  <SendAnnouncementButton
                    groupId={groupId}
                    viewerId={viewerId}
                    memberCount={memberCount}
                    isRow
                  />
                ) : null}
                {/* #352: „Pozvat do skupiny“ in place of „Sdílet pozvánku“; it opens below itself
                    (Figma D-07hd); while recruiting is paused (#606) it leaves out sharing the
                    page, the invites without approval still work (team 5. 12.) */}
                {nextStep && nextStep.action !== "invite" ? (
                  <GroupInviteMenu
                    group={group}
                    isRow
                  />
                ) : null}
                {/* PO 26. 11.: „V detailu skupiny nejde založit akce“ — from the management too */}
                <Button
                  asChild
                  variant="ghost"
                  className={ACTION_ROW_CLASS}
                >
                  <Link
                    to="/skupiny/$groupId/akce/nova"
                    params={{ groupId }}
                  >
                    <ActionRowContent icon={Plus}>Založit akci skupiny</ActionRowContent>
                  </Link>
                </Button>
              </div>
              <RecruitingPauseSwitch group={group} />
            </section>
            {/* N39: what can't be taken back, apart from the everyday actions, at the bottom */}
            <div className="md:col-start-1 md:row-start-3">
              <DestructiveSection
                title="Deaktivovat skupinu"
                description="Skupina zmizí z hledání a nikdo nový se nepřidá. Nadcházející akce skupiny se zruší. Členové i proběhlé akce zůstanou."
              >
                <DeactivateGroupButton
                  groupId={groupId}
                  groupName={group.name}
                  onDeactivated={onDeactivated}
                />
              </DestructiveSection>
            </div>
          </div>
        ) : (
          <CatalogState
            queries={[groupQuery]}
            errorTitle="Skupinu se nepodařilo načíst"
          />
        )}
      </div>
    </>
  )
}
