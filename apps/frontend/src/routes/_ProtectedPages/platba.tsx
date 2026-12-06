import { createFileRoute, redirect } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { isPremiumEnabled } from "@/config/env"

import { useSession } from "@/features/auth/hooks/useSession"
import { partnersKeys } from "@/features/partners/api/partnersQueryOptions"
import { PaymentPage } from "@/features/premium/components/PaymentPage"
import {
  isPlusProduct,
  PRODUCT_SEARCH,
  productFromSearch,
} from "@/features/premium/lib/premiumCopy"
import { paymentSearchSchema } from "@/features/premium/lib/premiumSearch"
import { ProfileLoading } from "@/features/profile/components/ProfileState"

/**
 * /platba (#354): the simulated card payment for a month or a year of Plus, one topping (#69) or
 * one promotion (#104).
 */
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
  const navigate = Route.useNavigate()
  const { user } = useSession()
  const product = productFromSearch(search.produkt ?? "plus")
  // the protected layout lets only a signed-in user in; the session is cached by then
  return user ? (
    <PaymentPage
      // another product or event is another page; a month and a year of Plus share one, so the
      // focus stays on „Měsíčně / Ročně“ (usePay makes another payment for the other one)
      key={`${user.id}:${isPlusProduct(product) ? "plus" : product}:${search.akce ?? ""}`}
      viewerId={user.id}
      product={product}
      eventId={search.akce}
      returnTab={search.zalozka}
      // Plus raises the daily limit of Najdi parťáka (#473)
      onPaid={() => void queryClient.invalidateQueries({ queryKey: partnersKeys.all() })}
      // „Měsíčně / Ročně“: the other Plus goes in the address, a reload keeps it
      onPlusProductChange={(next) =>
        void navigate({
          search: (previous) => ({ ...previous, produkt: PRODUCT_SEARCH[next] }),
          replace: true,
        })
      }
    />
  ) : (
    <ProfileLoading />
  )
}
