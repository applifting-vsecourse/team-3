import type { EventDetail } from "@/features/events/api/eventSchemas"

/**
 * What cancelling does to the event's running promotion, said before it is confirmed. The
 * upozornění go out within moments of promoting, maybe after this page was loaded, so an
 * unannounced one only says the rule. Null when none runs.
 */
export const cancelPromotionNote = ({
  recommendedUntil,
  hasPromotionReachedPeople,
}: Pick<EventDetail, "recommendedUntil" | "hasPromotionReachedPeople">): string | null => {
  if (!recommendedUntil) return null
  return hasPromotionReachedPeople
    ? "Promování se nevrátí, lidem v okolí už jsme o akci řekli."
    : "Promování se ti vrátí, jen když o něm ještě nikdo nedostal upozornění."
}
