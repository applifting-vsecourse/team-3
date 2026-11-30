import type { EventDetail, EventInput } from "@/features/events/api/eventSchemas"

/**
 * The edit form's starting values from the event (#41): everything the form can change, so
 * saving without touching a field keeps it — the practical info too (#543, it was left out
 * and a save cleared it).
 */
export function editFormValues(event: EventDetail): Partial<EventInput> {
  return {
    title: event.title,
    description: event.description,
    activityId: event.activity.id,
    localityId: event.locality.id,
    lat: event.lat,
    lng: event.lng,
    address: event.address,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    minParticipants: event.minParticipants,
    maxParticipants: event.maxParticipants,
    offAppCount: event.offAppCount,
    approvalMode: event.approvalMode,
    // only the organizer has it (#86): a fellow group admin's form leaves it out
    emailOnJoin: event.emailOnJoin ?? undefined,
    priceCzk: event.priceCzk ?? null,
    level: event.level ?? null,
    whatToBring: event.whatToBring ?? null,
  }
}
