import { useInfiniteQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { UserPen, UsersRound } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import { partnerDeckQueryOptions } from "@/features/partners/api/partnersQueryOptions"
import { DEFAULT_PARTNER_RADIUS } from "@/features/partners/lib/partnersSearch"

/**
 * The way to Najdi parťáka under the empty friends (#474). While the deck reports `missing`
 * (no locality, interests or onboarding) it leads to the profile instead: Najdi parťáka would
 * only end on its own empty state, a dead end (EDPB 03/2022). It reads the deck /partaci opens
 * with, so the visit there starts from the cache.
 */
export function PartnerFindButton({
  viewerId,
  variant,
}: {
  viewerId: string
  /** `outline` beside „Pozvi kamaráda“ on Můj profil (N46); the main one under empty friends. */
  variant?: "outline"
}) {
  const deck = useInfiniteQuery(partnerDeckQueryOptions(viewerId, DEFAULT_PARTNER_RADIUS))
  const missing = deck.data?.pages[0]?.missing ?? []
  const isProfileMissing = missing.length > 0
  // the profile's edit doesn't finish the onboarding: without it, the onboarding (review #479)
  const fillIn = missing.includes("onboarding") ? ROUTES.onboarding : ROUTES.editProfile
  return (
    <Button
      asChild
      size="lg"
      variant={variant}
    >
      {isProfileMissing ? (
        <Link to={fillIn}>
          <UserPen aria-hidden /> Doplnit profil
        </Link>
      ) : (
        <Link to={ROUTES.partners}>
          <UsersRound aria-hidden /> Najdi parťáka
        </Link>
      )}
    </Button>
  )
}
