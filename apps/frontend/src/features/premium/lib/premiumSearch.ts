import { z } from "zod"

/**
 * `/platba?produkt=plus|topovani|propagace&akce=<eventId>` (#354): what is bought, and the event
 * whose dialog the payment came from (#69, #104). Anything else is Plus without an event.
 */
export const paymentSearchSchema = z.object({
  produkt: z.enum(["plus", "topovani", "propagace"]).optional().catch(undefined),
  akce: z.string().min(1).max(64).optional().catch(undefined),
  /**
   * The dialog's tab the payment started from (#104): Plus bought from „Propagovat“ comes back
   * to that tab, not to topping. Without it, the tab of what is bought.
   */
  zalozka: z.enum(["topovani", "propagace"]).optional().catch(undefined),
})
export type PaymentSearch = z.infer<typeof paymentSearchSchema>

/**
 * The event detail's `?topovat=1` (#69): the topping dialog opens by itself — from the
 * organizer's e-mail (#405) and on the way back from paying. A typed-in `?topovat=1` arrives
 * as a number, the app's own links too; anything else is no dialog.
 */
export const eventDetailSearchSchema = z.object({
  topovat: z.literal(1).optional().catch(undefined),
  /** The same dialog on its promotion tab (#104): the way back from paying for a promotion. */
  propagovat: z.literal(1).optional().catch(undefined),
  /** QA-A008: back from signing in at a full event, the visitor goes on its waitlist. */
  cekat: z.literal(1).optional().catch(undefined),
  /** Just published (N26): the detail opens „Akce je venku“; the form's redirect sets it. */
  zverejneno: z.literal(1).optional().catch(undefined),
})
export type EventDetailSearch = z.infer<typeof eventDetailSearchSchema>

/**
 * The tab the address asks for. A link from outside (the e-mail, the way back from paying) names
 * it: `?topovat=1` is topping even for an event missing people, or a topping just bought would
 * open on a second purchase (review #579). Undefined while the dialog is closed.
 */
export const dialogTabOf = ({
  topovat,
  propagovat,
}: EventDetailSearch): "promotion" | "topping" | undefined =>
  propagovat === 1 ? "promotion" : topovat === 1 ? "topping" : undefined

/**
 * What „Zviditelnit akci“ itself writes in the address: promotion first for an event missing
 * people (#104, US-15), otherwise topping.
 */
export const dialogSearchOnOpen = (missingToMin: number): EventDetailSearch =>
  missingToMin > 0 ? { propagovat: 1, topovat: undefined } : { topovat: 1, propagovat: undefined }

/**
 * Where a visitor following the e-mail's `?topovat=1` or `?propagovat=1` (#104) signs in to
 * (review #567): back to the same detail with the dialog and its tab asked for, which then opens
 * for its organizer. Undefined while the session is unknown, for a signed-in viewer, without
 * either flag or with the paid plan off — the public detail then stays as it is.
 */
export const toppingSignInFrom = ({
  eventId,
  topovat,
  propagovat,
  viewerId,
  isEnabled,
}: {
  eventId: string
  topovat: EventDetailSearch["topovat"]
  propagovat?: EventDetailSearch["propagovat"]
  viewerId: string | null | undefined
  isEnabled: boolean
}): string | undefined => {
  if (!isEnabled || viewerId !== null) return undefined
  const path = `/akce/${encodeURIComponent(eventId)}`
  if (propagovat === 1) return `${path}?propagovat=1`
  if (topovat === 1) return `${path}?topovat=1`
  return undefined
}
