import { keepPreviousData, queryOptions } from "@tanstack/react-query"
import { z } from "zod"

import { api } from "@/lib/api-client"

import { adminKeys } from "@/features/admin/api/adminApi"

/**
 * „Akce a lidé“ in Správa (#353, Adela's design approved by the PO): every event, group and user
 * with what needs attention, and the panels. GET /api/admin/{summary,events,users,groups}.
 */

export const EVENT_FILTERS = ["all", "published", "hidden", "cancelled", "reported"] as const
export const USER_FILTERS = ["all", "active", "blocked", "reported", "new"] as const
export const GROUP_FILTERS = ["all", "active", "inactive", "reported"] as const
export type EventFilter = (typeof EVENT_FILTERS)[number]
export type UserFilter = (typeof USER_FILTERS)[number]
export type GroupFilter = (typeof GROUP_FILTERS)[number]

const personSchema = z.object({ id: z.string(), name: z.string() })
export type DirectoryPerson = z.infer<typeof personSchema>

/** `by` is null for a block from before the history kept who. */
const interventionSchema = z.object({ at: z.coerce.date(), by: personSchema.nullable() })
export type Intervention = z.infer<typeof interventionSchema>

const reportsSummarySchema = z.object({
  count: z.number(),
  reasons: z.array(z.object({ reason: z.string(), count: z.number() })),
})
export type OpenReportsSummary = z.infer<typeof reportsSummarySchema>

const directoryEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  activity: z.string(),
  startsAt: z.coerce.date(),
  locality: z.string(),
  approvedCount: z.number(),
  maxParticipants: z.number().nullable(),
  status: z.enum(["published", "cancelled", "hidden"]),
  cancelledAt: z.coerce.date().nullable(),
  organizer: personSchema,
  group: z.object({ id: z.string(), name: z.string() }).nullable(),
  openReports: reportsSummarySchema.nullable(),
  hidden: interventionSchema.nullable(),
})
export type DirectoryEvent = z.infer<typeof directoryEventSchema>

const directoryUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  nickname: z.string(),
  email: z.string(),
  createdAt: z.coerce.date(),
  organizedEvents: z.number(),
  adminGroups: z.number(),
  attention: z.object({ reports: z.number(), targets: z.number() }).nullable(),
  blocked: interventionSchema.nullable(),
})
export type DirectoryUser = z.infer<typeof directoryUserSchema>

const directoryGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  activity: z.string(),
  locality: z.string(),
  type: z.enum(["public", "closed"]),
  status: z.enum(["active", "inactive", "hidden"]),
  deactivatedAt: z.coerce.date().nullable(),
  members: z.number(),
  admins: z.array(personSchema),
  openReports: reportsSummarySchema.nullable(),
})
export type DirectoryGroup = z.infer<typeof directoryGroupSchema>

const pageSchema = <Item extends z.ZodTypeAny, Filter extends readonly [string, ...string[]]>(
  item: Item,
  filters: Filter,
) =>
  z.object({
    items: z.array(item),
    total: z.number(),
    page: z.number(),
    pageSize: z.number(),
    counts: z.record(z.enum(filters), z.number()),
  })

const eventsPageSchema = pageSchema(directoryEventSchema, EVENT_FILTERS)
const usersPageSchema = pageSchema(directoryUserSchema, USER_FILTERS)
const groupsPageSchema = pageSchema(directoryGroupSchema, GROUP_FILTERS)
export type EventsPage = z.infer<typeof eventsPageSchema>
export type UsersPage = z.infer<typeof usersPageSchema>
export type GroupsPage = z.infer<typeof groupsPageSchema>

const historyEntrySchema = z.object({
  id: z.string(),
  type: z.enum([
    "block_user",
    "hide_event",
    "hide_group",
    "delete_event",
    "delete_rating",
    "dismiss_reports",
  ]),
  targetType: z.string(),
  targetId: z.string(),
  targetLabel: z.string().nullable(),
  reason: z.string(),
  at: z.coerce.date(),
  by: personSchema,
  revertedAt: z.coerce.date().nullable(),
})
export type HistoryEntry = z.infer<typeof historyEntrySchema>

const reportQuoteSchema = z.object({
  reason: z.string(),
  note: z.string().nullable(),
  createdAt: z.coerce.date(),
  reporter: personSchema,
})
export type ReportQuote = z.infer<typeof reportQuoteSchema>

const eventDetailSchema = directoryEventSchema.extend({
  address: z.string(),
  createdAt: z.coerce.date(),
  cancelReason: z.string().nullable(),
  organizerSince: z.coerce.date(),
  // a blocked profile isn't public (#696): no „Profil organizátora“ to open
  organizerBlocked: z.boolean(),
  organizerEvents: z.number(),
  organizerGroups: z.number(),
  organizerHidden: z.array(z.object({ id: z.string(), title: z.string() })),
  reports: z.array(reportQuoteSchema),
  history: z.array(historyEntrySchema),
})
export type AdminEventDetail = z.infer<typeof eventDetailSchema>

const userDetailSchema = directoryUserSchema.extend({
  blockedReason: z.string().nullable(),
  isAdmin: z.boolean(),
  runs: z.array(
    z.object({
      type: z.enum(["event", "group"]),
      id: z.string(),
      title: z.string(),
      members: z.number().nullable(),
      startsAt: z.coerce.date().nullable(),
      status: z.enum(["published", "cancelled", "hidden", "active", "inactive"]),
      openReports: z.number(),
    }),
  ),
  reports: z.array(reportQuoteSchema),
  sentReports: z.number(),
  history: z.array(historyEntrySchema),
})
export type AdminUserDetail = z.infer<typeof userDetailSchema>

const openReportsSchema = z.object({ openReports: z.number() })

const summarySchema = z.object({
  events: z.number(),
  groups: z.number(),
  users: z.number(),
})
export type AdminSummary = z.infer<typeof summarySchema>

export type ListParams<Filter extends string> = {
  filter: Filter
  q?: string
  page: number
  /** Only the events' list has „Lokalita“. */
  localityId?: string
}

const searchParams = <Filter extends string>({
  filter,
  q,
  page,
  localityId,
}: ListParams<Filter>) => ({
  filter,
  page,
  ...(q ? { q } : {}),
  ...(localityId ? { localityId } : {}),
})

export const directoryKeys = {
  openReports: (viewerId: string) => [...adminKeys.all(), "open-reports", viewerId] as const,
  summary: (viewerId: string) => [...adminKeys.all(), "summary", viewerId] as const,
  list: (viewerId: string, type: "events" | "users" | "groups", params: ListParams<string>) =>
    [...adminKeys.all(), type, viewerId, params] as const,
  event: (viewerId: string, id: string) => [...adminKeys.all(), "event", viewerId, id] as const,
  user: (viewerId: string, id: string) => [...adminKeys.all(), "user", viewerId, id] as const,
}

/**
 * The waiting reports by „Správa“ in the header and in the tab Nahlášení. The header asks on
 * every page, so one count only, not the whole summary (review #353).
 */
export const adminOpenReportsQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: directoryKeys.openReports(viewerId),
    queryFn: async () =>
      openReportsSchema.parse(await api.get("admin/open-reports").json()).openReports,
    // a minute is fresh enough, as each intervention (a decision, a deactivation, a block)
    // invalidates adminKeys.all() and reads it again at once
    staleTime: 60_000,
  })

/** How many events, groups and users the switch of „Akce a lidé“ has. */
export const adminSummaryQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: directoryKeys.summary(viewerId),
    queryFn: async () => summarySchema.parse(await api.get("admin/summary").json()),
    staleTime: 60_000,
  })

// keepPreviousData: paging or typing in the search keeps the list on screen until the next one
export const adminEventsQueryOptions = (viewerId: string, params: ListParams<EventFilter>) =>
  queryOptions({
    queryKey: directoryKeys.list(viewerId, "events", params),
    queryFn: async () =>
      eventsPageSchema.parse(
        await api.get("admin/events", { searchParams: searchParams(params) }).json(),
      ),
    placeholderData: keepPreviousData,
  })

export const adminUsersQueryOptions = (viewerId: string, params: ListParams<UserFilter>) =>
  queryOptions({
    queryKey: directoryKeys.list(viewerId, "users", params),
    queryFn: async () =>
      usersPageSchema.parse(
        await api.get("admin/users", { searchParams: searchParams(params) }).json(),
      ),
    placeholderData: keepPreviousData,
  })

export const adminGroupsQueryOptions = (viewerId: string, params: ListParams<GroupFilter>) =>
  queryOptions({
    queryKey: directoryKeys.list(viewerId, "groups", params),
    queryFn: async () =>
      groupsPageSchema.parse(
        await api.get("admin/groups", { searchParams: searchParams(params) }).json(),
      ),
    placeholderData: keepPreviousData,
  })

export const adminEventDetailQueryOptions = (viewerId: string, id: string) =>
  queryOptions({
    queryKey: directoryKeys.event(viewerId, id),
    queryFn: async () =>
      eventDetailSchema.parse(await api.get(`admin/events/${encodeURIComponent(id)}`).json()),
  })

export const adminUserDetailQueryOptions = (viewerId: string, id: string) =>
  queryOptions({
    queryKey: directoryKeys.user(viewerId, id),
    queryFn: async () =>
      userDetailSchema.parse(await api.get(`admin/users/${encodeURIComponent(id)}`).json()),
  })
