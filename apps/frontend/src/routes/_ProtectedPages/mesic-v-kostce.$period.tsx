import { createFileRoute } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

import { useSession } from "@/features/auth/hooks/useSession"

import { OpenRecap } from "./-mesic-v-kostce/OpenRecap"
import { RecapsPage } from "./-mesic-v-kostce/RecapsPage"

export const Route = createFileRoute("/_ProtectedPages/mesic-v-kostce/$period")({
  component: RecapRoute,
})

/** One month open over the list; the upozornění, the e-mail and the banner lead right here. */
function RecapRoute() {
  const { period } = Route.useParams()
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
          viewerName={user.nickname}
          period={period}
          // replace: „Zpět“ then leads where the story was opened from, not into it again
          onClose={() => void navigate({ to: ROUTES.recaps, replace: true })}
        />
      }
    />
  )
}
