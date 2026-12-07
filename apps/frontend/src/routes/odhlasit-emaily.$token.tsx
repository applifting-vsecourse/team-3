import { createFileRoute } from "@tanstack/react-router"

import { AppHeader } from "@/app/AppHeader"
import { Seo } from "@/components/Seo"

import { EmailUnsubscribe } from "@/features/notifications/components/EmailUnsubscribe"

/** The footer's „Odhlásit tyhle e-maily“ (QA-A059): public, the signed token is the permission. */
export const Route = createFileRoute("/odhlasit-emaily/$token")({
  component: UnsubscribePage,
})

function UnsubscribePage() {
  const { token } = Route.useParams()
  return (
    <>
      <Seo
        title="Odhlášení e-mailů"
        isNoIndex
      />
      <AppHeader />
      <EmailUnsubscribe token={token} />
    </>
  )
}
