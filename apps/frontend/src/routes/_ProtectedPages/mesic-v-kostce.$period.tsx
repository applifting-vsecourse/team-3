import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import { ROUTES } from "@/app/routes"

import { useSession } from "@/features/auth/hooks/useSession"

import { OpenRecap } from "./-mesic-v-kostce/OpenRecap"
import { RecapsPage } from "./-mesic-v-kostce/RecapsPage"

export const Route = createFileRoute("/_ProtectedPages/mesic-v-kostce/$period")({
  // the open card, so „Zpět“ from an event leads back to it
  validateSearch: z.object({ karta: z.string().optional().catch(undefined) }),
  component: RecapRoute,
})

/** One month open over the list; the upozornění, the e-mail and the banner lead right here. */
function RecapRoute() {
  const { period } = Route.useParams()
  const { karta } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { user } = useSession()
  if (!user) return null
  return (
    <RecapsPage
      viewerId={user.id}
      story={
        <OpenRecap
          key={period}
          viewerId={user.id}
          period={period}
          startCard={karta}
          onCardChange={(card) =>
            void navigate({ search: { karta: card }, replace: true, resetScroll: false })
          }
          // replace: „Zpět“ then leads where the story was opened from, not into it again
          onClose={() => void navigate({ to: ROUTES.recaps, replace: true })}
        />
      }
    />
  )
}
