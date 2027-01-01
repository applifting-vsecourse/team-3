import type { ReactNode } from "react"

import type { EventDetail } from "@/features/events/api/eventSchemas"

import type { WaitlistActions } from "./WaitlistControl"

// Signed in means verified (#236): an unverified e-mail can't sign in, and an
// old session gets the API's 403 EMAIL_NOT_VERIFIED as the error message.
export type Viewer = { id: string }

export type ParticipationActionProps = {
  event: EventDetail
  /** null for a visitor */
  viewer: Viewer | null
  /** Login's `from`, so signing in comes back to this event. */
  signInFrom: string
  isPending: boolean
  /**
   * Resolve once the place or the request is saved, and reject when it
   * isn't: the page says why, a confirmation dialog stays open to try again.
   * A request may carry a message for the organizer (#175). Resolves with the detail as the
   * API answers, which says whether this place reached the minimum.
   */
  onJoin: (message?: string | null) => Promise<EventDetail>
  onLeave: () => Promise<unknown>
  /**
   * The organizer's primary action (#557), for who manages the event: the requests, sharing or
   * writing, by its state — the page builds it. It took the place of „Spravovat akci“: the
   * management is part of the detail now (PO 29. 11.).
   */
  organizerAction?: ReactNode
  /**
   * Waiting for a place on a full event (PO-08, #547): „Čekat na místo“ instead of a disabled
   * „Plno“ for a signed-in user who doesn't manage it. Without it a full event is just „Plno“.
   */
  waitlist?: WaitlistActions
  /**
   * A members-only event seen from outside its group: only the superadmin
   * gets one (#308), and the API refuses their join (403 MEMBERS_ONLY). The
   * way into the group stands in for joining, as for anyone outside (A-05i,
   * review #380); null while the group loads. Undefined for everyone else.
   */
  outsideGroup?: ReactNode
  /**
   * The stars the viewer gave this event (#528): rated, the rating page's link says so and
   * steps back to a secondary button; null when not rated. Undefined while it loads: no link
   * yet, so a rated event doesn't flash „Ohodnotit akci“ first.
   */
  myEventStars: number | null | undefined
  /** For tests; the event has started once `startsAt` is past it. */
  now?: Date
}
