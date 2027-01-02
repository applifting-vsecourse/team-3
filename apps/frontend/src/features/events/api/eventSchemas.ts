import { z } from "zod"

import { personSchema } from "@/lib/person"

export const publicEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable(),
  address: z.string(),
  lat: z.number(),
  lng: z.number(),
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
  // #346: the nickname, the full name only for whom the organizer is close to
  organizer: personSchema,
  group: z.object({ id: z.string(), name: z.string() }).nullable(),
  minParticipants: z.number(),
  maxParticipants: z.number().nullable(),
  // `approval`: a request the organizer approves; the landing page asks instead of promising (QA-06)
  approvalMode: z.enum(["open", "approval"]),
  approvedCount: z.number(),
  // people going outside the app (#556): counted in the occupancy, no names
  offAppCount: z.number().int().nonnegative().default(0),
  missingToMin: z.number(),
  freeSpots: z.number().nullable(),
  isFull: z.boolean(),
  isPromoted: z.boolean(),
  // promoted to this viewer (#104): only in the home page's interests and nearby sections
  isRecommended: z.boolean().optional(),
  // the start of the description for the map preview (#56); null without one
  summary: z.string().nullable(),
  // km from the chosen locality's centre when the request gave it (okolí, distance order; #57)
  distanceKm: z.number().nullable(),
  // past events only, in Proběhlé and on the group's page: the event's average rating for its
  // past card; null otherwise
  rating: z.object({ average: z.number().nullable(), count: z.number() }).nullish(),
  // „Od dobře hodnocených“ only (PO-04, #532): the organizer's rating, a group's event the
  // group's — why the event is in the pick; null elsewhere
  organizerRating: z.object({ average: z.number().nullable(), count: z.number() }).nullish(),
  // the organizer's own image (#77), at GET /api/images/:key; none = the activity's photo
  imageKey: z.string().nullish(),
  // only the group's members see it (B-055): every card says „Jen pro členy“ (QA-13)
  membersOnly: z.boolean().optional(),
  // only through its link (B-020): Pořádám offers no promotion then (review #599)
  isPrivate: z.boolean().optional(),
  // the signed-in viewer's own role (QA-06): „Pořádám“, „Jdu“, „Čekám na schválení“; null for a visitor
  viewerRole: z.enum(["organizer", "approved", "pending"]).nullish(),
})

export const publicEventsSchema = z.array(publicEventSchema)

export type PublicEvent = z.infer<typeof publicEventSchema>

// #346: the nickname, the full name only for whom the participant is close to
const eventParticipantSchema = personSchema

export type EventParticipant = z.infer<typeof eventParticipantSchema>

/** Who the event is for (#543), in the order the form offers them. */
export const EVENT_LEVELS = ["all", "beginner", "intermediate", "advanced"] as const
export type EventLevel = (typeof EVENT_LEVELS)[number]

/** „Příště“ (#548, PO-15): the next date after an event the user attended. */
export const nextEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  startsAt: z.coerce.date(),
})

export type NextEvent = z.infer<typeof nextEventSchema>

/** GET /api/events/:id */
export const eventDetailSchema = publicEventSchema.extend({
  description: z.string().nullable(),
  /** The organizer's e-mail for each sign-up (#86): only for who manages the event, else null. */
  emailOnJoin: z.boolean().nullish(),
  /** `private`: through its link only; `members`: only the group's members (B-055). */
  visibility: z.enum(["public", "private", "members"]),
  /** `hidden`: deactivated by the superadmin (#308); only the superadmin gets it, anyone else a 404. */
  status: z.enum(["published", "cancelled", "hidden"]),
  cancelReason: z.string().nullable(),
  /** When it was last saved; the edit form sends it back (QA-A266). */
  updatedAt: z.coerce.date().optional(),
  /** The practical facts (#543), each null when not given: CZK per person, 0 = free. */
  priceCzk: z.number().int().nullish(),
  level: z.enum(EVENT_LEVELS).nullish(),
  /** „Co s sebou“ */
  whatToBring: z.string().nullish(),
  /** Approved participants, only for those taking part (#174); null for anyone else, who gets only the occupancy. */
  participants: z.array(eventParticipantSchema).nullable(),
  /** The signed-in user's own participation; null for a visitor or someone not in. */
  myParticipation: z.enum(["pending", "approved", "rejected", "removed"]).nullable(),
  /** The viewer waits for a place on the full event (PO-08, #547); not a participation. */
  isOnWaitlist: z.boolean().default(false),
  /** Whether the API saw a valid session; false with a cached user = the session expired. */
  viewerSignedIn: z.boolean(),
  /** The organizer or, for a group's event, any of the group's admins (B-055). */
  canManage: z.boolean(),
  /** Who may edit it: who manages it, and the superadmin (#308), by the same rules. */
  canEdit: z.boolean(),
  /** The superadmin (#308): may deactivate and restore the event. */
  canModerate: z.boolean(),
  /** Why the superadmin deactivated it; only for the superadmin on a hidden event, null otherwise (#308). */
  hiddenReason: z.string().nullable(),
  /** The superadmin deactivated its group too (#71): only restoring the group brings it back. */
  hiddenWithGroup: z.boolean(),
  /** Its people already heard of a next event (QA-A062, review #735): only once; false for anyone else. */
  hasNotifiedPast: z.boolean(),
  /** The signed-in user saved it for later (PO-07, #546): a bookmark, no place; false for a visitor. */
  saved: z.boolean(),
  /** „Příště“ (#548): for who went to the event once it is over, else null. */
  nextEvent: nextEventSchema.nullish(),
  /** Until when the topping and the promotion run: only for its organizer, who pays for them. */
  promotedUntil: z.coerce.date().nullish(),
  recommendedUntil: z.coerce.date().nullish(),
  /** People got the running promotion's upozornění: cancelling the event won't give it back. */
  hasPromotionReachedPeople: z.boolean().nullish(),
})

export type EventDetail = z.infer<typeof eventDetailSchema>

// Same limits as the API (CreateEventMessageDto, #176).
export const MESSAGE_SUBJECT_MAX_LENGTH = 120
export const MESSAGE_BODY_MAX_LENGTH = 2000

export const eventMessageSchema = z.object({
  id: z.string(),
  subject: z.string(),
  body: z.string(),
  createdAt: z.coerce.date(),
  sender: personSchema,
})

/** GET /api/events/:id/messages, only for those who see „Kdo jde“ (#174, #176). */
export const eventMessagesSchema = z.object({
  /** Newest first. */
  messages: z.array(eventMessageSchema),
  /** All the event's messages; the list holds only the latest 50. */
  total: z.number(),
  /** How many more the viewer may send today; null unless they are the organizer of a published event. */
  remainingToday: z.number().nullable(),
})

export type EventMessage = z.infer<typeof eventMessageSchema>
export type EventMessages = z.infer<typeof eventMessagesSchema>

/** Body of POST /api/events/:id/messages (Figma D-04). */
export type EventMessageInput = { subject: string; body: string }

const eventRequestSchema = eventParticipantSchema.extend({
  requestedAt: z.coerce.date(),
  /** The applicant's message to the organizer (#175); only the organizer gets it. */
  message: z.string().nullable(),
})

export type EventRequest = z.infer<typeof eventRequestSchema>

/** GET /api/events/:id/participants — only for the organizer: who is in and who is waiting (#43, #53). */
export const eventParticipantsSchema = z.object({
  participants: z.array(eventParticipantSchema),
  /** Requests waiting for the organizer, oldest first; always empty without approval. */
  requests: z.array(eventRequestSchema),
})

/**
 * Tabs of „Moje akce“ in the API (B-035); `organizing` has the events of the
 * groups I run too (#70); `groups` the events of the groups I am a member of
 * where I don't go yet — Z mých skupin (#304); `past` the events that are over where I had an
 * approved place, the latest first — Proběhlé (#367); `saved` the events I saved for later that
 * I may see, past and cancelled ones after those still ahead — Uložené (PO-07, #546, #80).
 */
export type MyEventsTab = "attending" | "organizing" | "groups" | "past" | "saved"

/** GET /api/me/events?tab= — an event with the user's place in it. */
export const myEventSchema = publicEventSchema.extend({
  status: z.enum(["published", "cancelled"]),
  myParticipation: z.enum(["approved", "pending"]).nullable(),
  /** I wait for a place on the full event (PO-08, #547); only under `attending`. */
  isOnWaitlist: z.boolean().default(false),
  /** Requests waiting for approval; only under `organizing`. */
  pendingRequests: z.number().nullable(),
  /** The stars I gave the event (#66); null while I haven't rated it — Proběhlé (#367). */
  myEventStars: z.number().int().min(1).max(5).nullable(),
  /** Moderation deleted my rating: it can't be given again, so no „Ohodnotit“ (RATING_DELETED). */
  myRatingDeleted: z.boolean(),
  /** „Příště“ (#548): under `past`, for the events I went to; else null. */
  nextEvent: nextEventSchema.nullish(),
  /** Until when the topping and the promotion run: only for its organizer, who pays for them. */
  promotedUntil: z.coerce.date().nullish(),
  recommendedUntil: z.coerce.date().nullish(),
})

export const myEventsSchema = z.array(myEventSchema)

export type MyEvent = z.infer<typeof myEventSchema>

/** An event on its group's page (B-055): members-only ones are marked. */
export const groupEventSchema = publicEventSchema.extend({
  visibility: z.enum(["public", "members"]),
})

export type GroupEvent = z.infer<typeof groupEventSchema>

/** GET /api/groups/:id/events — upcoming soonest first, past the latest first (Figma A-08e). */
export const groupEventsSchema = z.object({
  upcoming: z.array(groupEventSchema),
  past: z.array(groupEventSchema),
  /** Members-only events someone outside the group can't see, only how many (QA-A469). */
  membersOnlyUpcoming: z.number().int().nonnegative().default(0),
})

/** POST /api/events answers with the detail and the link to share (B-021). */
export const createdEventSchema = eventDetailSchema.extend({ shareUrl: z.string() })

// The same limits as the API's CreateEventDto.
export const EVENT_TITLE_MAX_LENGTH = 120
export const EVENT_DESCRIPTION_MAX_LENGTH = 2000
export const EVENT_ADDRESS_MAX_LENGTH = 200
export const EVENT_MAX_PARTICIPANTS = 500
export const WHAT_TO_BRING_MAX_LENGTH = 200
export const EVENT_MAX_PRICE_CZK = 100_000

/** The body of POST /api/events. The organizer is the signed-in user, never sent. */
export type EventInput = {
  title: string
  description: string | null
  activityId: string
  localityId: string
  lat: number
  lng: number
  address: string
  startsAt: string
  /** Optional (B-021); null clears it when editing. */
  endsAt: string | null
  minParticipants: number
  /** Null: no maximum (PO 26. 11.); when editing it removes the one there was. */
  maxParticipants: number | null
  approvalMode: "open" | "approval"
  /** People going outside the app (#556); 0 when left empty. With the approved never above the maximum. */
  offAppCount?: number
  /** An e-mail to the organizer for each sign-up to an open event (#86); off by default. */
  emailOnJoin?: boolean
  /** A group's event (B-055), created by one of its admins; only when creating. */
  groupId?: string
  /** `members`: only the group's members see it and join it; only with `groupId`. */
  visibility?: "public" | "members"
  /** CZK per person, 0 = free (#543); null = not given, when editing it clears the price. */
  priceCzk?: number | null
  level?: EventLevel | null
  /** „Co s sebou“ (#543); null = not given. */
  whatToBring?: string | null
}

/**
 * GET /api/events returns at most this many (backend PUBLIC_EVENTS_LIMIT): a list this long
 * may have more, so it says „Víc než 200 akcí“ (Figma A-02 · celé Česko, comment in #55).
 */
export const PUBLIC_EVENTS_LIMIT = 200

/** Query parameters of GET /api/events, already resolved to ids. */
export type EventFilters = {
  localityId?: string
  dateFrom?: string
  dateTo?: string
  activityIds: string[]
  categoryIds: string[]
  /** free: not full yet; missing: still missing people to reach the minimum */
  capacity?: "free" | "missing"
  /** „Hledat v této oblasti“ (#56): west,south,east,north */
  bbox?: string
  /** Words in the title or the activity's keywords, without diacritics (#57). */
  q?: string
  /** The point distances are measured from: the chosen locality's centre (#57). */
  lat?: number
  lng?: number
  /** „Okolí +10 km“: at most this far from lat,lng (#57). */
  radiusKm?: number
  /** Nearest to lat,lng first (#57); soonest first without it. */
  sort?: "distance"
  /** Proběhlé (#61): the events that are over, newest first, instead of the upcoming ones. */
  past?: boolean
  /** At most this many (the API's default and maximum is 200); cut after the order, e.g. the 5 nearest (#299). */
  limit?: number
  /**
   * The quick picks' personal parts (#250), decided from the session by GET /api/home/events:
   * the activities of one's interests, well rated organizers, no events one already goes to.
   */
  interests?: boolean
  wellRated?: boolean
  notJoined?: boolean
  /** Not sent: the personal parts differ per user, so the cache keeps them apart. */
  viewerId?: string | null
}
