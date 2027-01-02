import { z } from "zod"

import { personSchema } from "@/lib/person"

export const GROUP_TYPES = ["public", "closed"] as const
export type GroupType = (typeof GROUP_TYPES)[number]

// Same limits as the API (CreateGroupDto), so the form says so before the server does.
export const GROUP_NAME_MAX_LENGTH = 80
export const GROUP_DESCRIPTION_MAX_LENGTH = 2000

export const membershipSchema = z.object({
  role: z.enum(["admin", "member"]),
  // blocked: set by an admin (#63), the user can't join again
  status: z.enum(["pending", "active", "blocked"]),
})

export const groupSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(GROUP_TYPES),
  activity: z.object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    category: z.object({
      id: z.string(),
      slug: z.string(),
      name: z.string(),
      icon: z.string(),
    }),
  }),
  locality: z.object({ id: z.string(), slug: z.string(), name: z.string() }),
  /** Approved members incl. admins; pending requests are not counted. */
  memberCount: z.number(),
  // the admins' own photo (#77), at GET /api/images/:key; none = the activity's photo
  imageKey: z.string().nullish(),
  // the signed-in viewer's own membership (QA-05): the card says „Jsi členem“, not „přidáš se“
  viewerMembership: membershipSchema.nullish(),
  // „Nabíráme nové členy“ is off; an API from before it sends none
  recruitingPaused: z.boolean().optional(),
})

export const groupsSchema = z.array(groupSchema)

export const groupDetailSchema = groupSchema.extend({
  description: z.string().nullable(),
  status: z.enum(["active", "inactive", "hidden"]),
  // #346: the nickname, the full name only for whom the admin is close to
  admins: z.array(personSchema),
  /** The signed-in viewer's own membership; null for a visitor or a non-member. */
  viewerMembership: membershipSchema.nullable(),
  /** Participants' ratings of the group as an organizer; an API from before it sends none. */
  rating: z.object({ average: z.number().nullable(), count: z.number() }).optional(),
  /** When it was last saved; the edit form sends it back (QA-A434). */
  updatedAt: z.coerce.date().optional(),
})

const memberEntrySchema = z.object({
  userId: z.string(),
  // #346: an admin gets the full name of every member and applicant
  nickname: z.string(),
  fullName: z.string().nullable(),
  /** The profile photo, null when they don't show it to the viewer. */
  photoKey: z.string().nullish(),
  role: z.enum(["admin", "member"]),
  since: z.coerce.date(),
  /** The applicant's message to the admins (#175); null for a member. */
  message: z.string().nullable(),
  /** #352: a member who came through the shared link or a personal invite; null otherwise. */
  joinedVia: z.enum(["link", "email"]).nullable().catch(null),
})

/** GET /api/groups/:id/members, only for an admin (Figma D-07). */
export const groupMembersSchema = z.object({
  requests: z.array(memberEntrySchema),
  members: z.array(memberEntrySchema),
  /** Blocked users (#63), the newest block first; `since` is when they were blocked. */
  // an API from before #63 sends none
  blocked: z.array(memberEntrySchema).default([]),
})

/** GET /api/me/groups (B-056): a group with my own membership. */
export const myGroupSchema = groupSchema.extend({
  membership: z.object({
    role: z.enum(["admin", "member"]),
    status: z.enum(["active", "pending"]),
  }),
  /** Requests waiting in a group I run (Moje › Skupiny › Spravuju, #304); null in any other. */
  pendingRequests: z.number().nullable(),
})

export const myGroupsSchema = z.array(myGroupSchema)

// Same limits as the API (CreateGroupAnnouncementDto, #194).
export const ANNOUNCEMENT_SUBJECT_MAX_LENGTH = 120
export const ANNOUNCEMENT_BODY_MAX_LENGTH = 2000

export const announcementSchema = z.object({
  id: z.string(),
  subject: z.string(),
  body: z.string(),
  createdAt: z.coerce.date(),
  sender: personSchema,
})

/** GET /api/groups/:id/announcements, only for active members and admins (#194). */
export const groupAnnouncementsSchema = z.object({
  /** Newest first. */
  announcements: z.array(announcementSchema),
  /** All the group's announcements; the list holds only the latest 50. */
  total: z.number(),
  /** How many more the viewer may send today; null unless they are an admin of an active group. */
  remainingToday: z.number().nullable(),
})

export type Group = z.infer<typeof groupSchema>
export type MyGroup = z.infer<typeof myGroupSchema>
export type GroupDetail = z.infer<typeof groupDetailSchema>
export type Membership = z.infer<typeof membershipSchema>
export type GroupMemberEntry = z.infer<typeof memberEntrySchema>
export type GroupMembers = z.infer<typeof groupMembersSchema>
export type Announcement = z.infer<typeof announcementSchema>
export type GroupAnnouncements = z.infer<typeof groupAnnouncementsSchema>

/** Body of POST /api/groups/:id/announcements (Figma D-08). */
export type AnnouncementInput = { subject: string; body: string }

/** Query parameters of GET /api/groups, already resolved to ids. */
export type GroupFilters = {
  localityId?: string
  activityIds: string[]
  categoryIds: string[]
  /** The name or the description, ignoring case and diacritics (#535). */
  q?: string
  /** Only groups with an upcoming event (#535). */
  upcoming?: boolean
}

/** Body of POST /api/groups and PATCH /api/groups/:id (Figma D-06). */
export type GroupInput = {
  name: string
  description: string | null
  activityId: string
  localityId: string
  type: GroupType
}
