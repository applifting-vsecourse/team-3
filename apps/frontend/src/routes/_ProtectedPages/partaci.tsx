import { useState } from "react"
import { createFileRoute } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"

import { useSession } from "@/features/auth/hooks/useSession"
import { friendsKeys } from "@/features/friends/api/friendsQueryOptions"
import { notificationKeys } from "@/features/notifications/api/notificationsQueryOptions"
import { partnersKeys } from "@/features/partners/api/partnersQueryOptions"
import { useRecordPartnersVisit } from "@/features/partners/hooks/usePartnerActions"
import { partnersSearchSchema, radiusFromSearch } from "@/features/partners/lib/partnersSearch"
import { PlusDialog } from "@/features/premium/components/plus/PlusDialog"
import { profileKeys } from "@/features/profile/api/profileQueryOptions"
import { ProfileLoading } from "@/features/profile/components/ProfileState"

import { PartnersPage } from "./-partaci/PartnersPage"

export const Route = createFileRoute("/_ProtectedPages/partaci")({
  component: PartnersRoute,
  validateSearch: partnersSearchSchema,
})

/** /partaci (#84): Najdi parťáka, linked from Můj profil and the end of the onboarding. */
function PartnersRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { queryClient } = Route.useRouteContext()
  const { user } = useSession()
  const [plusOpener, setPlusOpener] = useState<HTMLElement | null>(null)
  // the visit is kept on the server: „Parťáci v okolí“ stay off the landing page for 7 days (#474)
  useRecordPartnersVisit(user?.id)
  // the protected layout lets only a signed-in user in; the session is cached by then
  return user ? (
    <PartnersPage
      key={user.id}
      viewerId={user.id}
      viewerName={user.nickname}
      radiusKm={radiusFromSearch(search)}
      // replace: widening the okolí shouldn't fill the back button, as the filters of /akce
      onRadiusChange={(radius) => void navigate({ search: { okoli: `${radius}` }, replace: true })}
      // a request or a match changes „Lidé, které znám“ on the profile; a match accepts their
      // request and takes its upozornění along, so the bell counts it no longer (QA-A112)
      onFriendsChanged={() =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: friendsKeys.all() }),
          queryClient.invalidateQueries({ queryKey: notificationKeys.all() }),
        ])
      }
      // „Ukázat mě“ changes the profile's „Ukazovat mě v Najdi parťáka“
      onVisibilityChanged={() =>
        queryClient.invalidateQueries({ queryKey: profileKeys.self(user.id) })
      }
      onPlusOffer={setPlusOpener}
      // today's limit on Free: Plus in a dialog, the deck stays (PO 7. 12.)
      plusUpsell={
        <PlusDialog
          viewerId={user.id}
          context="partners"
          opener={plusOpener}
          onClose={() => setPlusOpener(null)}
          trigger={
            <Button
              variant="link"
              className="min-h-10 px-0"
            >
              Zobrazit tarify
            </Button>
          }
          // Plus raises the daily limit (#473): the deck asks again
          onPaid={() => void queryClient.invalidateQueries({ queryKey: partnersKeys.all() })}
          continueLabel="Hledat dál"
        />
      }
    />
  ) : (
    <ProfileLoading />
  )
}
