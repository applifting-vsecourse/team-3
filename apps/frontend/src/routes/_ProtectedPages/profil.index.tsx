import { useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"

import { isPremiumEnabled } from "@/config/env"
import { personLabel } from "@/lib/person"

import { useSession } from "@/features/auth/hooks/useSession"
import { FriendsPreview } from "@/features/friends/components/FriendsPreview"
import { InviteFriendButton } from "@/features/invites/components/InviteFriendButton"
import { InviteFriendSection } from "@/features/invites/components/InviteFriendSection"
import { notificationKeys } from "@/features/notifications/api/notificationsQueryOptions"
import { PartnerEntry } from "@/features/partners/components/PartnerEntry"
import { PlanSection } from "@/features/premium/components/PlanSection"
import { profileQueryOptions } from "@/features/profile/api/profileQueryOptions"
import { ProfilePage } from "@/features/profile/components/ProfilePage"
import { ProfileLoading } from "@/features/profile/components/ProfileState"
import { ReportDialog } from "@/features/reports/components/ReportDialog"
import { canReportRating } from "@/features/reports/lib/canReport"

export const Route = createFileRoute("/_ProtectedPages/profil/")({ component: ProfileRoute })

function ProfileRoute() {
  const { user } = useSession()
  // the protected layout lets only a signed-in user in; the session is cached by then
  return user ? (
    <ProfilePage
      key={user.id}
      viewerId={user.id}
      peopleContent={<People viewerId={user.id} />}
      bandActions={<BandInvite viewerId={user.id} />}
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

/** „Pozvi kamaráda“ in the band (#554): the share message names my interests. */
function BandInvite({ viewerId }: { viewerId: string }) {
  const profile = useQuery(profileQueryOptions(viewerId))
  return (
    <InviteFriendButton
      viewerId={viewerId}
      interests={profile.data?.interests.map(({ name }) => name) ?? []}
    />
  )
}

/**
 * „Lidé, které znám“ (#307), the way to Najdi parťáka (#84), the plan (#354) and „Pozvi
 * kamaráda“ (#406).
 */
function People({ viewerId }: { viewerId: string }) {
  // the page loads the profile anyway; the share message names my interests
  const profile = useQuery(profileQueryOptions(viewerId))
  const queryClient = useQueryClient()
  return (
    <div className="flex flex-col gap-8">
      <FriendsPreview
        viewerId={viewerId}
        // a decided request takes its upozornění along (#430): the bell counts it no longer
        onRequestDecided={() => queryClient.invalidateQueries({ queryKey: notificationKeys.all() })}
      />
      <PartnerEntry />
      {/* the plan and the toppings left (#354), only with the paid plan on */}
      {isPremiumEnabled ? <PlanSection viewerId={viewerId} /> : null}
      <InviteFriendSection
        viewerId={viewerId}
        interests={profile.data?.interests.map(({ name }) => name) ?? []}
      />
    </div>
  )
}
