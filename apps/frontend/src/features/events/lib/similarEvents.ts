import type { EventDetail } from "@/features/events/api/eventSchemas"

/**
 * /akce with the same activity in the event's locality (UX audit U2): „Podobné akce v okolí“
 * under a full event or a refused request, and the link under the „Podobné akce“ cards (#351).
 */
export const similarEventsSearch = (event: Pick<EventDetail, "locality" | "activity">) => ({
  lokalita: event.locality.slug,
  aktivita: event.activity.slug,
})
