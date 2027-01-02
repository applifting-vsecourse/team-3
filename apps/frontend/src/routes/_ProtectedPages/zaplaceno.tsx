import { createFileRoute, redirect } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { isPremiumEnabled } from "@/config/env"

import { useSession } from "@/features/auth/hooks/useSession"
import { paidSearchSchema } from "@/features/premium/api/checkoutSchemas"
import { ProfileLoading } from "@/features/profile/components/ProfileState"

import { PaidPage } from "./-zaplaceno/PaidPage"

/**
 * /zaplaceno: where Stripe sends the payer back. The address only names the payment; whether
 * it is paid is what the server finds out from Stripe.
 */
export const Route = createFileRoute("/_ProtectedPages/zaplaceno")({
  validateSearch: paidSearchSchema,
  beforeLoad: () => {
    if (!isPremiumEnabled) throw redirect({ to: ROUTES.home })
  },
  component: PaidRoute,
})

function PaidRoute() {
  const { platba, odkud } = Route.useSearch()
  const { user } = useSession()
  // the protected layout lets only a signed-in user in; the session is cached by then
  return user ? (
    <PaidPage
      key={`${user.id}:${platba ?? ""}`}
      viewerId={user.id}
      viewerName={user.name}
      paymentId={platba}
      origin={odkud}
    />
  ) : (
    <ProfileLoading />
  )
}
