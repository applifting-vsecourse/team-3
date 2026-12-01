import { z } from "zod"

/**
 * `/platba?produkt=plus|topovani|propagace&akce=<eventId>` (#354): what is bought, and the event
 * whose dialog the payment came from (#69, #104). Anything else is Plus without an event.
 */
export const paymentSearchSchema = z.object({
  produkt: z.enum(["plus", "topovani", "propagace"]).optional().catch(undefined),
  akce: z.string().min(1).max(64).optional().catch(undefined),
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
})
export type EventDetailSearch = z.infer<typeof eventDetailSearchSchema>

/**
 * Where a visitor following the e-mail's `?topovat=1` signs in to (review #567): back to the
 * same detail with the dialog asked for, which then opens for its organizer. Undefined while the
 * session is unknown, for a signed-in viewer, without `?topovat=1` or with the paid plan off —
 * the public detail then stays as it is.
 */
export const toppingSignInFrom = ({
  eventId,
  topovat,
  viewerId,
  isEnabled,
}: {
  eventId: string
  topovat: EventDetailSearch["topovat"]
  viewerId: string | null | undefined
  isEnabled: boolean
}): string | undefined =>
  isEnabled && topovat === 1 && viewerId === null
    ? `/akce/${encodeURIComponent(eventId)}?topovat=1`
    : undefined
