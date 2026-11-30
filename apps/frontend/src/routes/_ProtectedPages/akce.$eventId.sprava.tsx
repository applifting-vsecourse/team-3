import { createFileRoute, redirect } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

import { MANAGEMENT_ANCHORS } from "@/features/events/lib/manageEvent"

/**
 * The old „Správa akce“ (Figma D-03, D-03d) is part of the event's detail now (#557, PO 29. 11.:
 * one click less, no going back and forth between two screens). Old links — e-mails, upozornění,
 * bookmarks — still work: they land on the detail's organizer part, or on the anchor they carry
 * (`#zadosti`, `#ucastnici`, `#hodnoceni`). `replace`, so „Zpět“ doesn't bounce back here.
 */
export const Route = createFileRoute("/_ProtectedPages/akce/$eventId/sprava")({
  beforeLoad: ({ params, location }) => {
    throw redirect({
      to: ROUTES.eventDetail,
      params: { eventId: params.eventId },
      hash: location.hash || MANAGEMENT_ANCHORS.section,
      replace: true,
    })
  },
})
