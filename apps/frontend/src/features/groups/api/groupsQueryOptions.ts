import { keepPreviousData, queryOptions, skipToken } from "@tanstack/react-query"

import { api } from "@/lib/api-client"
import { GROUPS_ROOT } from "@/lib/query-roots"

import {
  groupAnnouncementsSchema,
  groupDetailSchema,
  groupMembersSchema,
  groupsSchema,
  myGroupsSchema,
  type GroupFilters,
} from "@/features/groups/api/groupSchemas"

export const groupKeys = {
  all: () => GROUPS_ROOT,
  lists: () => [...groupKeys.all(), "list"] as const,
  list: (filters: GroupFilters | undefined) => [...groupKeys.lists(), filters] as const,
  // under lists(): joining, leaving and deciding requests refresh it with the other lists
  mine: (viewerId: string) => [...groupKeys.lists(), "mine", viewerId] as const,
  details: () => [...groupKeys.all(), "detail"] as const,
  detail: (id: string) => [...groupKeys.details(), id] as const,
  members: (id: string) => [...groupKeys.detail(id), "members"] as const,
  // under lists(): joining or leaving a group refreshes its siblings' „Jsi členem“ too (#361)
  similar: (id: string, viewerId: string | null) =>
    [...groupKeys.lists(), "similar", id, viewerId] as const,
  // under detail(id): joining or leaving refreshes them with the group
  announcements: (id: string, viewerId: string | null) =>
    [...groupKeys.detail(id), "announcements", viewerId] as const,
}

// Repeated keys (activityId=a&activityId=b) — the API doesn't take activityId[].
export const toSearchParams = (filters: GroupFilters): URLSearchParams => {
  const params = new URLSearchParams()
  if (filters.localityId) params.set("localityId", filters.localityId)
  for (const id of filters.activityIds) params.append("activityId", id)
  for (const id of filters.categoryIds) params.append("categoryId", id)
  if (filters.q) params.set("q", filters.q)
  if (filters.upcoming) params.set("upcoming", "true")
  return params
}

/** `filters` is undefined until the catalog has resolved the URL's slugs to ids. */
export const groupsQueryOptions = (filters: GroupFilters | undefined) =>
  queryOptions({
    queryKey: groupKeys.list(filters),
    queryFn: filters
      ? async () =>
          groupsSchema.parse(
            await api.get("groups", { searchParams: toSearchParams(filters) }).json(),
          )
      : skipToken,
    // Keep the current list on screen while a changed filter loads.
    placeholderData: keepPreviousData,
  })

/**
 * The group as the viewer sees it: the answer carries their own membership,
 * so the viewer is part of the key (signing in or out refetches). `viewerId`
 * is undefined while the session loads, then nothing is fetched yet; null is
 * a visitor.
 */
export const groupQueryOptions = (id: string, viewerId: string | null | undefined) =>
  queryOptions({
    queryKey: [...groupKeys.detail(id), "viewer", viewerId ?? null] as const,
    queryFn:
      viewerId === undefined
        ? skipToken
        : async () => groupDetailSchema.parse(await api.get(`groups/${id}`).json()),
  })

/** Requests and members for the group's management; the API answers 403 to anyone but an admin. */
export const groupMembersQueryOptions = (id: string, { isEnabled = true } = {}) =>
  queryOptions({
    queryKey: groupKeys.members(id),
    queryFn: isEnabled
      ? async () => groupMembersSchema.parse(await api.get(`groups/${id}/members`).json())
      : skipToken,
  })

/** „Moje“ on /skupiny (B-056); the viewer is in the key, so another account doesn't see them. */
export const myGroupsQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: groupKeys.mine(viewerId),
    queryFn: async () => myGroupsSchema.parse(await api.get("me/groups").json()),
  })

/**
 * The group's announcements (#194); the API answers 403 to anyone but an
 * active member or admin, so the page asks only for them. The viewer is in
 * the key: an admin's answer also carries what is left of today's limit.
 */
export const groupAnnouncementsQueryOptions = (
  id: string,
  viewerId: string | null | undefined,
  { isEnabled = true } = {},
) =>
  queryOptions({
    queryKey: groupKeys.announcements(id, viewerId ?? null),
    queryFn:
      isEnabled && viewerId
        ? async () =>
            groupAnnouncementsSchema.parse(await api.get(`groups/${id}/announcements`).json())
        : skipToken,
  })

/**
 * „Podobné skupiny“ on a group's page (#361): up to four active groups of the same activity,
 * the same locality first. With the viewer in the key: each card carries their own membership.
 * An error is not shown (the section is an extra), so no retry.
 */
export const similarGroupsQueryOptions = (id: string, viewerId: string | null) =>
  queryOptions({
    queryKey: groupKeys.similar(id, viewerId),
    queryFn: async () =>
      groupsSchema.parse(await api.get(`groups/${encodeURIComponent(id)}/similar`).json()),
    retry: false,
  })
