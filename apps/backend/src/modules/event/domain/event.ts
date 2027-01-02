import type { PersonNameRow } from '@/modules/person/domain/person-name';
import type { RatingSummary } from '@/modules/rating/domain/rating-summary';
import { LatLng } from '@/shared/geo/distance';
import { BoundingBox } from './bounding-box';
import { Capacity, CapacityFilter } from './capacity';
import type { ViewerRole } from './event-viewer';

/** Filters of the public event list (B-023, sprint 2 version). */
export type PublicEventFilters = {
  /** A city includes all its districts ("Praha" = Praha 1–22), a district only itself. */
  localityId?: string;
  /** Prague calendar day "YYYY-MM-DD", inclusive. */
  dateFrom?: string;
  /** Prague calendar day "YYYY-MM-DD", inclusive. */
  dateTo?: string;
  /** Activities and whole categories add up (OR). */
  activityIds?: string[];
  categoryIds?: string[];
  /** `free`: not full yet; `missing`: still missing people to reach the minimum. */
  capacity?: CapacityFilter;
  /**
   * Only events whose place is in the map's visible area (#56); adds up with the locality (AND).
   * /akce sends no locality with it: there the area replaces the locality.
   */
  bbox?: BoundingBox;
  /** Words found in the title, the activity's name or its keywords, without diacritics (#57). */
  q?: string;
  /** Where distances are measured from: the centre of the chosen locality (#57). */
  point?: LatLng;
  /** Only events at most this far from `point` („okolí +10 km“, #57). */
  radiusKm?: number;
  /**
   * Proběhlé (#61): events that are over (`eventOverWhere`, #272), newest
   * first, instead of the upcoming ones. Still only published public events.
   */
  past?: boolean;
  /**
   * The signed-in viewer, from the session, never from the request: the
   * events of a group that blocked them are left out (#63).
   */
  viewerId?: string;
  /**
   * Also the members-only events of the viewer's groups (Podobné akce, #351); never on the
   * public list, whose filters come from the request. Needs `viewerId`.
   */
  membersOnlyOfViewer?: boolean;
};

/**
 * Order of the public event list (B-023): `date` soonest first, the default;
 * `popular` the most interest first (#156, `rankByInterest`); `distance` the
 * nearest to `point` first (#57).
 */
export const PUBLIC_EVENT_SORTS = ['date', 'popular', 'distance'] as const;
export type PublicEventSort = (typeof PUBLIC_EVENT_SORTS)[number];

/** An event as listed publicly, on the list and on the map. */
export type PublicEvent = {
  id: string;
  title: string;
  /** The start of the description for the map preview (#56, `summarize`); null without one. */
  summary: string | null;
  startsAt: Date;
  endsAt: Date | null;
  address: string;
  lat: number;
  lng: number;
  activity: {
    id: string;
    slug: string;
    name: string;
    /** What the search finds it by besides the name (#57); not in the API. */
    keywords: string[];
    category: { id: string; slug: string; name: string; icon: string };
  };
  locality: { id: string; slug: string; name: string };
  /**
   * #346: with the full name (`name`), which never leaves the server as it is: the response
   * names the organizer by the viewer (`toPerson`, PublicEventResponseDto).
   */
  organizer: PersonNameRow;
  /** Set for a group's event (B-055); the group is then shown as the organizer. */
  group: { id: string; name: string } | null;
  minParticipants: number;
  maxParticipants: number | null;
  /** `approval`: a request the organizer approves; the landing page asks, not promises (QA-06). */
  approvalMode: 'open' | 'approval';
  capacity: Capacity;
  isPromoted: boolean;
  /**
   * Promoted to the viewer (#104): only on their home page, in „Podle tvých zájmů“ and
   * „Kousek od tebe“, when the event fits them; the card says „Promováno“.
   */
  isRecommended?: boolean;
  /** The organizer's own image (#77), served at `/api/images/:key`; null = the activity's photo. */
  imageKey: string | null;
  /** From the filters' `point`, null without one (#57). */
  distanceKm: number | null;
  /** Proběhlé only (#61): the event's average rating, for its past card. */
  rating?: RatingSummary;
  /** Only the group's members see it (B-055); every card says so (QA-13). */
  membersOnly?: boolean;
  /** Only through its link (B-020): topping and promotion don't apply (review #599). */
  isPrivate?: boolean;
  /**
   * The signed-in viewer's own role (QA-06), added by the service for the
   * lists that know the session; absent or null for a visitor.
   */
  viewerRole?: ViewerRole | null;
  /**
   * „Od dobře hodnocených“ only (PO-04, #532): whose rating put the event there, the group's
   * for a group's event (`ratingKeyOf`), so its card says why it is in the pick.
   */
  organizerRating?: RatingSummary;
};

/**
 * An approved participant, as listed on the event detail; #346: named by the
 * viewer in the response (`toPerson`), the full name only to the close.
 */
export type EventParticipant = PersonNameRow;

/**
 * A request waiting for the organizer (#53), with when it was sent and the
 * applicant's message (#175). Only the organizer's management gets it.
 */
export type EventRequest = PersonNameRow & {
  requestedAt: Date;
  message: string | null;
};

/** What the organizer's management page lists (#43, #53). */
export type EventManagementView = {
  participants: EventParticipant[];
  requests: EventRequest[];
};

/** Who the event is for (#543): everyone, beginners, intermediate, advanced. */
export const EVENT_LEVELS = [
  'all',
  'beginner',
  'intermediate',
  'advanced',
] as const;
export type EventLevel = (typeof EVENT_LEVELS)[number];

/**
 * The practical facts of an event (#543), each optional: null = not given,
 * never shown. A price of 0 is free; an unknown price is null, never „free“.
 */
export type EventPracticalInfo = {
  /** CZK per person, a whole number; 0 = free. */
  priceCzk: number | null;
  level: EventLevel | null;
  /** „Co s sebou“, at most `WHAT_TO_BRING_MAX_LENGTH` characters. */
  whatToBring: string | null;
};

/** An event on its detail page (B-026). */
export type EventDetail = PublicEvent &
  EventPracticalInfo & {
    description: string | null;
    approvalMode: 'open' | 'approval';
    /** The organizer's e-mail for each sign-up to an open event (#86); the API shows it only to who manages it. */
    emailOnJoin: boolean;
    /** `private` = reachable through its link only; `members` = the group's members only. */
    visibility: 'public' | 'private' | 'members';
    /** `deleted` never leaves the service (404), `hidden` only to the superadmin (#308). */
    status: 'published' | 'cancelled' | 'hidden' | 'deleted';
    cancelReason: string | null;
    /**
     * When it was last changed: the edit form sends it back, so a save over someone else's
     * newer change is refused instead of silently undoing it (QA-A266).
     */
    updatedAt?: Date;
  };

/** The detail and, for those taking part, who is coming (#174, `canSeeParticipants`). */
export type EventDetailView = Omit<EventDetail, 'emailOnJoin'> & {
  /**
   * The organizer's e-mail for each sign-up (#86), only for the organizer: it goes to them, so
   * a fellow admin of the group neither sees nor changes it (review #398). Null for anyone else.
   */
  emailOnJoin: boolean | null;
  /** Null for anyone who may not see the names; they get only `capacity`. */
  participants: EventParticipant[] | null;
  /** The signed-in viewer's own participation; null for a visitor or someone not in. */
  myParticipation: 'pending' | 'approved' | 'rejected' | 'removed' | null;
  /** The viewer waits for a place on the full event (PO-08, #547); false for a visitor. */
  isOnWaitlist: boolean;
  /**
   * Whether the server saw a signed-in viewer. Lets the app tell an expired
   * session from a signed-in user who just doesn't get the names (#174).
   */
  viewerSignedIn: boolean;
  /** Whether the viewer manages the event (B-055, `canManageEvent`). */
  canManage: boolean;
  /** Whether the viewer may edit it: who manages it, and the superadmin (#308). */
  canEdit: boolean;
  /** The superadmin (#308): may deactivate and restore the event. */
  canModerate: boolean;
  /**
   * Its people already heard of a next event (QA-A062, review #735): „Dát vědět lidem z minula“
   * works once per event. Only for who manages a past event, false for anyone else.
   */
  hasNotifiedPast: boolean;
  /** Why it was deactivated; only for the superadmin, null for anyone else (#308, review #380). */
  hiddenReason: string | null;
  /**
   * The superadmin deactivated its group too (#71, review #706): restoring the event alone is
   * refused, restoring the group brings it back. False for anyone but the superadmin.
   */
  hiddenWithGroup: boolean;
  /** The signed-in viewer saved the event for later (PO-07, #546); false for a visitor. */
  saved: boolean;
  /**
   * „Příště“ (#548): the next date of the event's group or organizer, only for who attended
   * it once it is over (`pickNextEvent`); null or missing otherwise.
   */
  nextEvent?: NextEvent | null;
  /**
   * Until when its topping and promotion run (`placementOf`): only for the event's organizer,
   * who pays for them. Null or missing for anyone else, who gets just `isPromoted`.
   */
  promotedUntil?: Date | null;
  recommendedUntil?: Date | null;
  /** Cancelling won't give the running promotion back; only for who pays for it. */
  hasPromotionReachedPeople?: boolean;
};

/** The two sections of a group's page (B-055): Nadcházející and Proběhlé. */
export type GroupEventsWhen = 'upcoming' | 'past';

/** An event on its group's page (B-055): members-only ones are marked. */
export type GroupEvent = PublicEvent & { visibility: 'public' | 'members' };

/** A group's events, as its page lists them. */
export type GroupEvents = {
  upcoming: GroupEvent[];
  past: GroupEvent[];
  /**
   * Upcoming members-only events the viewer can't see, only how many (QA-A469): the page then
   * says they are there for members, not that the group plans nothing. 0 for a member.
   */
  membersOnlyUpcoming: number;
};

/**
 * Tabs of „Moje akce“ (B-035). Under `organizing` are the events of the groups
 * I'm an admin of too (B-055). `groups`: Moje › Akce › Z mých skupin (#304),
 * events of my groups I don't go to yet. `past`: Moje › Akce › Proběhlé
 * (#367), the history that used to be on the profile. `saved`: Moje › Akce ›
 * Uložené (PO-07, #546), events I bookmarked without taking a place.
 */
export const MY_EVENTS_TABS = [
  'attending',
  'organizing',
  'groups',
  'past',
  'saved',
] as const;
export type MyEventsTab = (typeof MY_EVENTS_TABS)[number];

/** An event in „Moje akce“: with the user's own place in it. */
export type MyEvent = PublicEvent & {
  /** A cancelled event stays in the list with its label (Q11). */
  status: 'published' | 'cancelled';
  /** Only a place that is still on; withdrawn, rejected and removed aren't listed. */
  myParticipation: 'approved' | 'pending' | null;
  /** I wait for a place (PO-08, #547): only under `attending`, false elsewhere. */
  isOnWaitlist: boolean;
  /** Requests waiting for the organizer; null under `attending`, which isn't the user's business. */
  pendingRequests: number | null;
  /**
   * The stars I gave the event (#66), so Proběhlé shows „tvoje ★ N“ instead of „Ohodnotit“
   * (#367); null while I haven't rated it, or the rating was deleted by moderation.
   */
  myEventStars: number | null;
  /**
   * My rating was deleted by moderation: Proběhlé offers no „Ohodnotit“, as it can only be
   * restored, not given again (RATING_DELETED, #367). False under the other tabs.
   */
  myRatingDeleted: boolean;
  /** „Příště“ (#548) under `past`, for the events I attended; null or missing otherwise. */
  nextEvent?: NextEvent | null;
  /**
   * Until when its topping and promotion run (`placementOf`): only for the event's organizer,
   * who pays for them. Null or missing for anyone else, who gets just `isPromoted`.
   */
  promotedUntil?: Date | null;
  recommendedUntil?: Date | null;
};

/**
 * „Příště“ (#548, PO-15): the next date after an event the viewer attended,
 * so they come back. Only its id, title and start: the app links to it.
 */
export type NextEvent = { id: string; title: string; startsAt: Date };

/** What the organizer fills in when creating an event (B-021). */
export type NewEvent = {
  title: string;
  description: string | null;
  activityId: string;
  localityId: string;
  lat: number;
  lng: number;
  address: string;
  startsAt: Date;
  endsAt: Date | null;
  minParticipants: number;
  maxParticipants: number | null;
  /**
   * People going outside the app (#556): they count to the minimum and the
   * maximum, but have no names. Never more than the maximum.
   */
  offAppCount: number;
  approvalMode: 'open' | 'approval';
  /** An e-mail to the organizer for each sign-up to an open event (#86). */
  emailOnJoin: boolean;
  /** A group's event (B-055); null for a person's own. */
  groupId: string | null;
  /** `members` only for a group's event. */
  visibility: 'public' | 'members';
} & EventPracticalInfo;

/** What the organizer may change on an event (B-028, #41): not the activity nor the way of joining. */
export type EventChanges = Partial<
  Pick<
    NewEvent,
    | 'title'
    | 'description'
    | 'localityId'
    | 'lat'
    | 'lng'
    | 'address'
    | 'startsAt'
    | 'endsAt'
    | 'minParticipants'
    | 'maxParticipants'
    | 'offAppCount'
    | 'emailOnJoin'
    | 'priceCzk'
    | 'level'
    | 'whatToBring'
  >
>;
