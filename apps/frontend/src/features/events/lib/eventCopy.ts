import { z } from "zod"

import type { EventDetail, EventInput } from "@/features/events/api/eventSchemas"

/**
 * „Zopakovat akci“ (PO-11, #534): the new-event form opened with `?z=<eventId>` starts as a copy
 * of that event, as Meetup's and Eventbrite's „Copy event“ and Google Calendar's „Duplicate“ do.
 * Only the form is filled: the copy is a new event, with no participants, requests, ratings or
 * messages of the old one.
 */
export const eventCopySearchSchema = z.object({ z: z.string().min(1).optional().catch(undefined) })

/**
 * What the copy needs of the old event's group, from GET /api/groups/:id (the groups feature has
 * the whole detail; a feature reads only itself).
 */
export const copyGroupSchema = z.object({
  status: z.enum(["active", "inactive", "hidden"]),
  viewerMembership: z.object({ role: z.string(), status: z.string() }).nullable(),
})

export type CopyGroup = z.infer<typeof copyGroupSchema>

/** A copy stays the group's only while the viewer runs it: its active admin, and it is running. */
export const canOrganizeFor = (group: CopyGroup): boolean =>
  group.status === "active" &&
  group.viewerMembership?.role === "admin" &&
  group.viewerMembership.status === "active"

/**
 * The form's starting values copied from `event`: what it is, where, for how many, how people
 * join and what it costs, for whom, what to bring. Never the date and time — the copy needs a new term, picked anew. `groupId`: the group
 * the form creates the event for (null for one's own); who sees it carries over only within the
 * same group, a group's activity is the group's (the form keeps it locked).
 */
export function eventCopyValues(event: EventDetail, groupId: string | null): Partial<EventInput> {
  const values: Partial<EventInput> = {
    title: event.title,
    description: event.description,
    activityId: event.activity.id,
    localityId: event.locality.id,
    lat: event.lat,
    lng: event.lng,
    address: event.address,
    minParticipants: event.minParticipants,
    maxParticipants: event.maxParticipants,
    approvalMode: event.approvalMode,
    // the practical info too, as Meetup's „Copy event“ (QA-A104); the people off the app belong
    // to the one term, not to the copy
    priceCzk: event.priceCzk ?? null,
    level: event.level ?? null,
    whatToBring: event.whatToBring ?? null,
  }
  // the organizer's own setting (#86): null for a fellow group admin, who then starts with it off
  if (typeof event.emailOnJoin === "boolean") values.emailOnJoin = event.emailOnJoin
  if (groupId !== null && event.group?.id === groupId && event.visibility !== "private") {
    values.visibility = event.visibility
  }
  return values
}

/**
 * Why a group's event is copied as one's own: the group is no longer running, or the viewer no
 * longer runs it. Either way the copy is public — only a group's event can be members-only.
 */
export type CopyFallback = "inactive" | "notAdmin"

/** The line above the copied form: whose copy it is, and that the term is new. */
export function eventCopyNote(
  event: Pick<EventDetail, "title" | "group">,
  fallback: CopyFallback | null,
) {
  const lines = [`Kopie akce „${event.title}“. Vyber nový termín.`]
  if (fallback && event.group) {
    lines.push(
      fallback === "inactive"
        ? `Skupina ${event.group.name} už není aktivní, kopie bude tvoje vlastní, veřejná akce.`
        : `Skupinu ${event.group.name} už nespravuješ, kopie bude tvoje vlastní, veřejná akce.`,
    )
  }
  return lines.join(" ")
}

/** Why there is nothing to copy: an event the viewer can't manage, or one that didn't load. */
export const COPY_REFUSED = "Zkopírovat jde jen akci, kterou spravuješ. Formulář je prázdný."
export const COPY_FAILED = "Akci ke zkopírování se nepodařilo načíst. Formulář je prázdný."

const EXTENSION_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
}

/**
 * The copied photo's type: the one it was served with, else from its key's extension, else
 * JPEG — the upload refuses a file without one.
 */
export function copiedPhotoType(servedType: string, imageKey: string): string {
  if (servedType) return servedType
  const extension = imageKey.includes(".") ? imageKey.split(".").pop()!.toLowerCase() : ""
  return EXTENSION_TYPES[extension] ?? "image/jpeg"
}
