import { createFileRoute, redirect } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { isPremiumEnabled } from "@/config/env"

import { useSession } from "@/features/auth/hooks/useSession"
import { partnersKeys } from "@/features/partners/api/partnersQueryOptions"
import { PaymentPage } from "@/features/premium/components/PaymentPage"
import { productFromSearch } from "@/features/premium/lib/premiumCopy"
import { paymentSearchSchema } from "@/features/premium/lib/premiumSearch"
import { ProfileLoading } from "@/features/profile/components/ProfileState"

/** /platba (#354): the simulated card payment for Plus or one topping (#69). */
export const Route = createFileRoute("/_ProtectedPages/platba")({
  validateSearch: paymentSearchSchema,
  beforeLoad: () => {
    if (!isPremiumEnabled) throw redirect({ to: ROUTES.home })
  },
  component: PaymentRoute,
})

function PaymentRoute() {
  const search = Route.useSearch()
  const { queryClient } = Route.useRouteContext()
  const { user } = useSession()
  const product = productFromSearch(search.produkt ?? "plus")
  // the protected layout lets only a signed-in user in; the session is cached by then
  return user ? (
    <PaymentPage
      // another product or event is another payment
      key={`${user.id}:${product}:${search.akce ?? ""}`}
      viewerId={user.id}
      product={product}
      eventId={search.akce}
      returnTab={search.zalozka}
      // Plus raises the daily limit of Najdi parťáka (#473)
      onPaid={() => void queryClient.invalidateQueries({ queryKey: partnersKeys.all() })}
    />
  ) : (
    <ProfileLoading />
  )
}
