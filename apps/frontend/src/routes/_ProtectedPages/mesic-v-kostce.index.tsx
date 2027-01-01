import { createFileRoute } from "@tanstack/react-router"

import { useSession } from "@/features/auth/hooks/useSession"

import { RecapsPage } from "./-mesic-v-kostce/RecapsPage"

export const Route = createFileRoute("/_ProtectedPages/mesic-v-kostce/")({
  component: RecapsRoute,
})

/** The months that ended, from the banner on Moje and from Můj profil. */
function RecapsRoute() {
  const { user } = useSession()
  return user ? <RecapsPage viewerId={user.id} /> : null
}
