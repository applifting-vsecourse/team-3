import { createFileRoute, redirect } from "@tanstack/react-router"

/**
 * „Moje“ from the navigation: always Akce. Requests waiting in my groups are a number on the tab
 * Skupiny: opening that tab instead looked like a mistake. /moje/akce asks for the sign-in itself.
 */
export const Route = createFileRoute("/_ProtectedPages/moje/")({
  beforeLoad: () => {
    // what the page came with goes along, e.g. the result of verifying the e-mail
    throw redirect({ to: "/moje/akce", replace: true, state: true })
  },
})
