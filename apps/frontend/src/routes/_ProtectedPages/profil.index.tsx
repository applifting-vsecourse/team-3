import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"

import { isPremiumEnabled } from "@/config/env"
import { personLabel } from "@/lib/person"

import { useSession } from "@/features/auth/hooks/useSession"
import { friendListsQueryOptions } from "@/features/friends/api/friendsQueryOptions"
import { FriendsPreview } from "@/features/friends/components/FriendsPreview"
import { InviteFriendButton } from "@/features/invites/components/InviteFriendButton"
import { InviteFriendSection } from "@/features/invites/components/InviteFriendSection"
import { PartnerFindButton } from "@/features/partners/components/PartnerFindButton"
import { PlacementsSection } from "@/features/premium/components/placements/PlacementsSection"
import { PlanSection } from "@/features/premium/components/plus/PlanSection"
import { profileQueryOptions } from "@/features/profile/api/profileQueryOptions"
import { ProfileLoading } from "@/features/profile/components/ProfileState"
import { profileSearchSchema } from "@/features/profile/lib/profileTabs"
import { ReportDialog } from "@/features/reports/components/ReportDialog"
import { canReportRating } from "@/features/reports/lib/canReport"

import { ProfilePage } from "./-profil/ProfilePage"

export const Route = createFileRoute("/_ProtectedPages/profil/")({
  component: ProfileRoute,
  validateSearch: profileSearchSchema,
})

function ProfileRoute() {
  const { user } = useSession()
  const { zalozka } = Route.useSearch()
  const navigate = Route.useNavigate()
  // the count in the tab Přátelé; the tab's list reads the same query
  const friends = useQuery({ ...friendListsQueryOptions(user?.id ?? ""), enabled: Boolean(user) })
  // the protected layout lets only a signed-in user in; the session is cached by then
  return user ? (
    <ProfilePage
      key={user.id}
      viewerId={user.id}
      tab={zalozka ?? "o-mne"}
      // replace: switching tabs shouldn't fill the back button, as in Moje
      onTabChange={(next) =>
        void navigate({ search: { zalozka: next === "o-mne" ? undefined : next }, replace: true })
      }
      friendsCount={friends.data?.friends.length}
      peopleContent={<People viewerId={user.id} />}
      // the plan, what is left of it (#354) and what it runs, only with the paid plan on
      aboutContent={
        isPremiumEnabled ? (
          <div className="grid gap-8 md:grid-cols-2 md:gap-12">
            <PlanSection viewerId={user.id} />
            <PlacementsSection viewerId={user.id} />
          </div>
        ) : null
      }
      // #67: a rating of me or my event that crosses the line goes to the superadmin
      renderRatingReport={(rating, role) =>
        // a deleted or blocked author is null (QA-A135): the comment is still shown, so it can
        // still be reported, as on someone else's profile
        canReportRating({ authorId: rating.author?.id ?? null }, user) ? (
          <ReportDialog
            targetType={role === "participant" ? "participant_rating" : "rating"}
            targetId={rating.id}
            label="Nahlásit"
            title="Nahlásit hodnocení"
            triggerName={`Nahlásit hodnocení od ${
              rating.author
                ? personLabel(rating.author)
                : role === "participant"
                  ? "organizátora"
                  : "účastníka"
            }`}
            quote={rating.comment}
            stars={{ stars: rating.stars }}
            className="-ml-2"
          />
        ) : null
      }
    />
  ) : (
    <ProfileLoading />
  )
}

/**
 * The tab Přátelé (N46): „Lidé, které znám“ (#307) with „Pozvi kamaráda“ (#554) and „Najdi
 * parťáka“ (#84) on top, then the invite link itself, how many joined and a new link (#406).
 */
function People({ viewerId }: { viewerId: string }) {
  // the page loads the profile anyway; the share message names my interests
  const profile = useQuery(profileQueryOptions(viewerId))
  const interests = profile.data?.interests.map(({ name }) => name) ?? []
  return (
    <>
      <FriendsPreview
        viewerId={viewerId}
        actions={
          <>
            <InviteFriendButton
              viewerId={viewerId}
              interests={interests}
              isOnPage
            />
            <PartnerFindButton
              viewerId={viewerId}
              variant="outline"
            />
          </>
        }
      />
      <InviteFriendSection
        viewerId={viewerId}
        interests={interests}
      />
    </>
  )
}
