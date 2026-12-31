import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  skipToken,
} from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { EVENTS_ROOT } from "@/lib/query-roots"

import {
  eventDetailSchema,
  eventMessagesSchema,
  eventParticipantsSchema,
  groupEventsSchema,
  myEventsSchema,
  publicEventsSchema,
  type EventFilters,
  type MyEventsTab,
} from "@/features/events/api/eventSchemas"
import { isEventOver } from "@/features/events/lib/formatEvent"

export const eventKeys = {
  all: () => EVENTS_ROOT,
  lists: () => [...eventKeys.all(), "list"] as const,
  list: (filters: EventFilters | undefined) => [...eventKeys.lists(), filters] as const,
  // under lists(), so joining, leaving, creating, editing and cancelling refresh it too
  mine: (tab: MyEventsTab, viewerId: string) =>
    [...eventKeys.lists(), "mine", tab, viewerId] as const,
  // members-only events depend on the viewer's membership (#70): joining or
  // leaving the group changes `membership`, and so the answer
  group: (groupId: string, viewerId: string | null, membership: string | null) =>
    [...eventKeys.lists(), "group", groupId, viewerId, membership] as const,
  // under lists(), so joining, leaving and cancelling an event refresh its similar ones too (#351);
  // joining a group refreshes them by this key (`useJoinGroup`)
  similar: (eventId: string, viewerId: string | null) =>
    [...eventKeys.lists(), "similar", eventId, viewerId] as const,
  // the cards' bookmark (#80); the viewer's own, so with them
  savedIds: (viewerId: string) => [...eventKeys.all(), "saved-ids", viewerId] as const,
  details: () => [...eventKeys.all(), "detail"] as const,
  // The viewer is part of the key, and it must stay the user, not just
  // signed-in vs. visitor: whether the names come depends on the viewer's
  // role in this event (organizer, approved, group member; #174), so two
  // signed-in users can get different answers for the same event.
  detail: (eventId: string, viewerId: string | null) =>
    [...eventKeys.details(), eventId, viewerId] as const,
  // a mutation's key: a card that came back finds its „Jdu“ still on the way (Měsíc v kostce)
  join: (eventId: string, viewerId: string) =>
    [...eventKeys.all(), "join", eventId, viewerId] as const,
  // under detail(): joining, leaving and cancelling refresh them with the event (#176)
  messages: (eventId: string, viewerId: string | null) =>
    [...eventKeys.detail(eventId, viewerId), "messages"] as const,
  // the organizer's list (#43); with the viewer, so nobody else gets it from the cache
  participants: (eventId: string, viewerId: string | null) =>
    [...eventKeys.all(), "participants", eventId, viewerId] as const,
}

// Repeated keys (activityId=a&activityId=b) — the API doesn't take activityId[].
export const toSearchParams = (filters: EventFilters): URLSearchParams => {
  const params = new URLSearchParams()
  if (filters.localityId) params.set("localityId", filters.localityId)
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom)
  if (filters.dateTo) params.set("dateTo", filters.dateTo)
  for (const id of filters.activityIds) params.append("activityId", id)
  for (const id of filters.categoryIds) params.append("categoryId", id)
  if (filters.capacity) params.set("capacity", filters.capacity)
  if (filters.bbox) params.set("bbox", filters.bbox)
  if (filters.q) params.set("q", filters.q)
  if (filters.lat !== undefined && filters.lng !== undefined) {
    params.set("lat", String(filters.lat))
    params.set("lng", String(filters.lng))
  }
  if (filters.radiusKm) params.set("radiusKm", String(filters.radiusKm))
  if (filters.sort) params.set("sort", filters.sort)
  if (filters.past) params.set("past", "true")
  if (filters.limit) params.set("limit", String(filters.limit))
  if (filters.interests) params.set("interests", "true")
  if (filters.wellRated) params.set("wellRated", "true")
  if (filters.notJoined) params.set("notJoined", "true")
  return params
}

/** A quick pick's personal parts need the session: GET /api/home/events (#250). */
export const eventsPath = (filters: EventFilters): string =>
  filters.interests || filters.wellRated || filters.notJoined ? "home/events" : "events"

/** A page of the list (#374); `nextCursor` null on the last one. */
export const fetchEventsPage = async (filters: EventFilters, after?: string) => {
  const searchParams = toSearchParams(filters)
  if (after) searchParams.set("after", after)
  const response = await api.get(eventsPath(filters), { searchParams })
  return {
    events: publicEventsSchema.parse(await response.json()),
    nextCursor: response.headers?.get("X-Next-Cursor") ?? null,
  }
}

/**
 * The first page of the list; `data` is its events.
 * `filters` is undefined until the catalog has resolved the URL's slugs to ids.
 */
export const eventsQueryOptions = (filters: EventFilters | undefined) =>
  queryOptions({
    queryKey: eventKeys.list(filters),
    queryFn: filters ? () => fetchEventsPage(filters) : skipToken,
    select: (page) => page.events,
    // Keep the current list on screen while a changed filter loads.
    placeholderData: keepPreviousData,
  })

/**
 * The /akce list with „Načíst další“ (#374). The first page is the same cached query as
 * `eventsQueryOptions` (the tab's count), so it isn't fetched twice; a refresh reloads the
 * loaded pages one after another, each from the new end of the one before.
 */
export const eventPagesQueryOptions = (filters: EventFilters | undefined) =>
  infiniteQueryOptions({
    queryKey: [...eventKeys.list(filters), "pages"] as const,
    queryFn: filters
      ? ({ pageParam, client }) =>
          pageParam
            ? fetchEventsPage(filters, pageParam)
            : client.fetchQuery(eventsQueryOptions(filters))
      : skipToken,
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  })

/**
 * How often a page asks again while it waits for someone else's decision
 * (#53): the organizer's management page for new requests, the requester's
 * detail for the answer. Focus and coming back to the tab refresh too, but two
 * windows side by side never lose sight, so without this neither would move.
 * Only while the tab is visible (TanStack's default).
 */
export const LIVE_REFRESH_MS = 10_000

/**
 * `viewerId` is undefined until the session is known, so the right variant is
 * fetched. Asks again every LIVE_REFRESH_MS while the viewer's own request
 * waits for the organizer, and with `isLive` (the management page) all the
 * time for the organizer, for the capacity. Not for a missing or cancelled event.
 */
export const eventDetailQueryOptions = (
  eventId: string,
  viewerId: string | null | undefined,
  { isLive = false }: { isLive?: boolean } = {},
) =>
  queryOptions({
    queryKey: eventKeys.detail(eventId, viewerId ?? null),
    queryFn:
      viewerId === undefined
        ? skipToken
        : async () =>
            eventDetailSchema.parse(await api.get(`events/${encodeURIComponent(eventId)}`).json()),
    refetchInterval: ({ state }) => {
      const event = state.data
      // a missing or cancelled event has nothing left to wait for
      if (state.status === "error" || !event || event.status === "cancelled") return false
      const now = new Date()
      // a request is decided before the start at the latest, the capacity matters until the end
      // (QA-A089: an old event's page asked again every 10 s forever)
      const isWaiting = event.myParticipation === "pending" && event.startsAt > now
      const isManagedLive = isLive && event.canManage && !isEventOver(event, now)
      return isWaiting || isManagedLive ? LIVE_REFRESH_MS : false
    },
  })

/**
 * Who is in and who is waiting, for the management page (#43, #53). Only the
 * organizer may ask (the API answers anyone else 403), so the page asks once
 * the detail says so. While it is open, new requests show up by themselves.
 */
export const eventParticipantsQueryOptions = (
  eventId: string,
  viewerId: string | null | undefined,
  isOrganizer: boolean,
  /** Over or cancelled: nothing new comes, so it is asked once (QA-A089). */
  isFinal = false,
) =>
  queryOptions({
    queryKey: eventKeys.participants(eventId, viewerId ?? null),
    queryFn: isOrganizer
      ? async () =>
          eventParticipantsSchema.parse(
            await api.get(`events/${encodeURIComponent(eventId)}/participants`).json(),
          )
      : skipToken,
    refetchInterval: isFinal ? false : LIVE_REFRESH_MS,
  })

/**
 * The organizer's messages to the participants (#176). The API answers 403
 * to anyone who doesn't see „Kdo jde“ (#174), so the page asks only when the
 * detail brought the names. The viewer is in the key: the organizer's answer
 * also carries what is left of today's limit.
 */
export const eventMessagesQueryOptions = (
  eventId: string,
  viewerId: string | null | undefined,
  { isEnabled = true } = {},
) =>
  queryOptions({
    queryKey: eventKeys.messages(eventId, viewerId ?? null),
    queryFn:
      isEnabled && viewerId
        ? async () =>
            eventMessagesSchema.parse(
              await api.get(`events/${encodeURIComponent(eventId)}/messages`).json(),
            )
        : skipToken,
  })

/** A tab of „Moje akce“ (B-035), soonest first; with the viewer, so nobody else gets it from the cache. */
export const myEventsQueryOptions = (tab: MyEventsTab, viewerId: string) =>
  queryOptions({
    queryKey: eventKeys.mine(tab, viewerId),
    queryFn: async () =>
      myEventsSchema.parse(await api.get("me/events", { searchParams: { tab } }).json()),
  })

/**
 * A group's upcoming and past events for its page (#70, Figma A-08e).
 * Members-only events come only to its members, so the viewer and their
 * membership's status are in the key; `viewerId` is undefined while the
 * session loads.
 */
export const groupEventsQueryOptions = (
  groupId: string,
  viewerId: string | null | undefined,
  membership: string | null = null,
) =>
  queryOptions({
    queryKey: eventKeys.group(groupId, viewerId ?? null, membership),
    queryFn:
      viewerId === undefined
        ? skipToken
        : async () =>
            groupEventsSchema.parse(
              await api.get(`groups/${encodeURIComponent(groupId)}/events`).json(),
            ),
  })

/**
 * „Podobné akce“ under an event's detail (#351): up to four upcoming events of the same activity
 * or category near it — public ones and the members-only events of the viewer's groups. The
 * viewer is in the key for both: the members-only events are theirs alone, and a group that
 * blocked them is left out (#63). An error is not shown (the section is an extra), so no retry.
 */
export const similarEventsQueryOptions = (eventId: string, viewerId: string | null) =>
  queryOptions({
    queryKey: eventKeys.similar(eventId, viewerId),
    queryFn: async () =>
      publicEventsSchema.parse(
        await api.get(`events/${encodeURIComponent(eventId)}/similar`).json(),
      ),
    retry: false,
  })
