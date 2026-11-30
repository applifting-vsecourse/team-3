import { createFileRoute, redirect } from "@tanstack/react-router"

import { AppHeader } from "@/app/AppHeader"
import { ROUTES } from "@/app/routes"
import { isPremiumEnabled } from "@/config/env"

import { useSession } from "@/features/auth/hooks/useSession"
import { PlansPage } from "@/features/premium/components/PlansPage"

/** /tarify (#354): public, so a visitor sees what Plus holds before signing up. */
export const Route = createFileRoute("/tarify")({
  beforeLoad: () => {
    // without the paid plan the page doesn't exist, as its API (PREMIUM_ENABLED)
    if (!isPremiumEnabled) throw redirect({ to: ROUTES.home })
  },
  component: PlansRoute,
})

function PlansRoute() {
  const session = useSession()
  return (
    <>
      <AppHeader />
      <main className="flex-1">
        <PlansPage viewerId={session.user?.id ?? null} />
      </main>
    </>
  )
}
