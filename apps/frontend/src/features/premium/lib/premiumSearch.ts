import { z } from "zod"

/**
 * `/platba?produkt=plus|topovani&akce=<eventId>` (#354): what is bought, and the event whose
 * topping dialog the payment came from (#69). Anything else is Plus without an event.
 */
export const paymentSearchSchema = z.object({
  produkt: z.enum(["plus", "topovani"]).optional().catch(undefined),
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
})
export type EventDetailSearch = z.infer<typeof eventDetailSearchSchema>
