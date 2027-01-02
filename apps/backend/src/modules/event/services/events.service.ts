import { matchesCapacity } from '@/modules/event/domain/capacity';
import {
  EventChanges,
  EventDetail,
  EventDetailView,
  EventManagementView,
  GroupEvents,
  MyEvent,
  MyEventsTab,
  NewEvent,
  NextEvent,
  PublicEvent,
  PublicEventFilters,
  PublicEventSort,
} from '@/modules/event/domain/event';
import {
  encodeCursor,
  EventCursor,
  isAfterCursor,
} from '@/modules/event/domain/event-cursor';
import {
  durationProblem,
  startAheadProblem,
} from '@/modules/event/domain/event-dates';
import {
  EVENT_ID_PATTERN,
  eventPreviewHtml,
  isPreviewable,
} from '@/modules/event/domain/event-link-preview';
import {
  canReadMessages,
  canSendMessages,
  decideMessage,
  EventMessage,
  EventMessages,
  MessageInput,
  MessageRefusal,
  MESSAGES_SHOWN,
  remainingMessages,
} from '@/modules/event/domain/event-message';
import { isEventOver } from '@/modules/event/domain/event-over';
import { previewCardFacts } from '@/modules/event/domain/event-preview-card';
import { matchesSearch } from '@/modules/event/domain/event-search';
import {
  decideUpdate,
  lifecycleRefusal,
  UpdateRefusal,
} from '@/modules/event/domain/event-update';
import {
  canManageEvent,
  EventViewer,
  viewerRoleOf,
} from '@/modules/event/domain/event-viewer';
import { rankByInterest } from '@/modules/event/domain/interest';
import {
  NextEventSource,
  pickNextEvent,
} from '@/modules/event/domain/next-event';
import { canSeeParticipants } from '@/modules/event/domain/participant-visibility';
import {
  decideJoin,
  decideLeave,
  decideRemove,
  decideRequests,
  ParticipationRefusal,
  RemovalRefusal,
  type ParticipationStatus,
} from '@/modules/event/domain/participation';
import { startOfPragueDayOf } from '@/modules/event/domain/prague-day';
import {
  isPromotingList,
  promotedFirst,
} from '@/modules/event/domain/promoted';
import {
  isSettledNear,
  pickSimilarEvents,
  SIMILAR_EVENTS_SHOWN,
  SIMILAR_NEAR_KM,
  type SimilarSource,
} from '@/modules/event/domain/similar-events';
import {
  decideWaitlist,
  freesPlace,
  WaitlistRefusal,
} from '@/modules/event/domain/waitlist';
import type { FreedPlace } from '@/modules/event/repositories/assign-freed-places';
import { EventRepository } from '@/modules/event/repositories/event.repository';
import { EventPreviewCardService } from '@/modules/event/services/event-preview-card.service';
import { summarizeChange } from '@/modules/notification/domain/event-change';
import { freedPlaceNews } from '@/modules/notification/domain/place-freed';
import { NotificationService } from '@/modules/notification/services/notification.service';
import type { Made } from '@/shared/cache/bytes-cache';
import { distanceKm, LatLng } from '@/shared/geo/distance';
import { NewImage, prepareImage } from '@/shared/image/uploaded-image';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

/** Shown as they are in the app (409 with the code). */
const REFUSAL_MESSAGES: Record<ParticipationRefusal, string> = {
  EVENT_FULL: 'Akce je plná.',
  ALREADY_JOINED: 'Na akci už máš místo nebo žádost.',
  EVENT_STARTED: 'Akce už začala.',
  EVENT_CANCELLED: 'Akce je zrušená.',
  EVENT_UNAVAILABLE: 'Akce není dostupná.',
  // rejected or removed; neutral, as the organizer may be a woman
  PARTICIPATION_REFUSED: 'Na akci se už přihlásit nemůžeš.',
  NOT_JOINED: 'Na akci nemáš místo ani žádost.',
  NOT_PENDING: 'Žádost už není aktuální: mezitím byla vyřízená, nebo stažená.',
  MEMBERS_ONLY: 'Akce je jen pro členy skupiny.',
};

const REMOVAL_REFUSAL_MESSAGES: Record<RemovalRefusal, string> = {
  EVENT_CANCELLED: 'Akce je zrušená.',
  EVENT_UNAVAILABLE: 'Akce není dostupná.',
  EVENT_STARTED: 'Akce už začala, účastníka odebrat nejde.',
  NOT_APPROVED: 'Tenhle člověk už na akci místo nemá.',
};

const groupInactive = (): ConflictException =>
  new ConflictException({
    code: 'GROUP_INACTIVE',
    message: 'Skupina už není aktivní.',
  });

const plusRequired = (): HttpException =>
  new HttpException(
    {
      code: 'PLUS_REQUIRED',
      message:
        'Všechny akce jen pro členy zdarma už máš založené. Další jde založit s tarifem Plus, veřejnou založíš i bez něj.',
    },
    HttpStatus.PAYMENT_REQUIRED,
  );

// MEMBERS_ONLY is the 403 of the detail, here found under the lock (#266)
const refused = (refusal: ParticipationRefusal): HttpException =>
  refusal === 'MEMBERS_ONLY'
    ? new ForbiddenException({
        code: refusal,
        message: REFUSAL_MESSAGES[refusal],
      })
    : new ConflictException({
        code: refusal,
        message: REFUSAL_MESSAGES[refusal],
      });

const WAITLIST_REFUSAL_MESSAGES: Record<
  Exclude<WaitlistRefusal, ParticipationRefusal>,
  string
> = {
  NOT_FULL: 'Na akci je volné místo, přihlas se rovnou.',
  ORGANIZER_WAITLIST:
    'Na akci, kterou spravuješ, se na místo nečeká. Můžeš zvýšit maximum.',
};

const waitlistRefused = (refusal: WaitlistRefusal): HttpException =>
  refusal === 'NOT_FULL' || refusal === 'ORGANIZER_WAITLIST'
    ? new ConflictException({
        code: refusal,
        message: WAITLIST_REFUSAL_MESSAGES[refusal],
      })
    : refused(refusal);

const updateRefused = (refusal: UpdateRefusal): HttpException => {
  switch (refusal.code) {
    case 'EVENT_CANCELLED':
      return new ConflictException({
        code: refusal.code,
        message: 'Zrušenou akci nejde upravit.',
      });
    case 'EVENT_HIDDEN':
      return new ConflictException({
        code: refusal.code,
        message: 'Deaktivovanou akci nejde upravit. Nejdřív ji obnov.',
      });
    case 'EVENT_STARTED':
      // B-028: changing a started event is a 400
      return new BadRequestException({
        code: 'EVENT_STARTED',
        message: 'Akce už začala, upravit ji nejde.',
      });
    case 'INVALID_CAPACITY':
    case 'INVALID_END':
      return new BadRequestException({
        code: refusal.code,
        message: refusal.problem,
      });
    case 'EVENT_CHANGED_MEANWHILE':
      return new ConflictException({
        code: refusal.code,
        message:
          'Akci mezitím upravil někdo jiný. Načti stránku znovu a své změny udělej ještě jednou.',
      });
  }
};

const messageRefused = (refusal: MessageRefusal): HttpException =>
  refusal === 'EVENT_CANCELLED'
    ? new ConflictException({
        code: refusal,
        message: 'Zrušené akci už zprávu poslat nejde.',
      })
    : new HttpException(
        {
          code: refusal,
          message: 'Dnes už k akci další zprávu poslat nemůžeš. Zkus to zítra.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );

// One endpoint serves both the list and the map in sprint 2, without paging
// (deviation from B-023, which has paging and a separate /events/map).
export const PUBLIC_EVENTS_LIMIT = 200;
// Safety cap for the filters and orders the database can't do (capacity, the
// search, okolí, popular), which have to load events before filtering or
// ranking them. The endpoint is public, so the query must stay bounded however
// many events exist. Known limit: the search (`q`) only looks through the
// SCAN_LIMIT soonest events of the locality (or of the whole country), so a
// match further in the future can be missed once there are more (BACKLOG B-023).
export const SCAN_LIMIT = 2000;
export const MY_EVENTS_LIMIT = 200;
/** Bounds the one query of „Příště“ (#548); the groups and organizers of one's history have far fewer upcoming events. */
export const NEXT_EVENT_SCAN_LIMIT = 500;

/** Each event's exact distance from the point (#57); unchanged without a point. */
const withDistance = (
  events: PublicEvent[],
  point: LatLng | undefined,
): PublicEvent[] =>
  point
    ? events.map((event) => ({
        ...event,
        distanceKm: distanceKm(point, event),
      }))
    : events;

/**
 * The distance as the card shows it, to one decimal. Only for the response:
 * the circle compares the exact distance, or 10.04 km would pass „+10 km“.
 */
const roundDistance = (event: PublicEvent): PublicEvent =>
  event.distanceKm === null
    ? event
    : { ...event, distanceKm: Math.round(event.distanceKm * 10) / 10 };

/**
 * Nearest first; equally far in the input's order – soonest first, Proběhlé newest first
 * (the sort is stable).
 */
const byDistance = (events: PublicEvent[]): PublicEvent[] =>
  [...events].sort(
    (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
  );
// Per section of a group's page; the endpoint is public, so it stays bounded.
export const GROUP_EVENTS_LIMIT = 50;

@Injectable()
export class EventsService {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly notifications: NotificationService,
    private readonly previewCards: EventPreviewCardService,
  ) {}

  /**
   * Upcoming public events matching the filters, at most `limit`: soonest
   * first, or with `popular` the most interest first (#156). With `past`
   * (Proběhlé, #61) the events that are over, newest first, each with its
   * average rating.
   */
  async getPublicEvents(
    filters: PublicEventFilters,
    options: { sort?: PublicEventSort; limit?: number } = {},
    now: Date = new Date(),
  ): Promise<PublicEvent[]> {
    const { events } = await this.findPublicEvents(filters, options, now);
    return this.withRatings(filters, events.map(roundDistance));
  }

  /**
   * A page of the same list (#374): at most `limit` events behind `after`, and
   * the cursor of the next page, null on the last one. `keep` narrows the list
   * before the cut (the quick picks). The orders and filters the database can't
   * do still see only the SCAN_LIMIT soonest events.
   */
  async getPublicEventsPage(
    filters: PublicEventFilters,
    {
      sort,
      limit = PUBLIC_EVENTS_LIMIT,
      after,
      keep,
    }: {
      sort?: PublicEventSort;
      limit?: number;
      after?: EventCursor;
      keep?: (events: PublicEvent[]) => Promise<PublicEvent[]>;
    } = {},
    now: Date = new Date(),
  ): Promise<{ events: PublicEvent[]; nextCursor: string | null }> {
    // one more than asked tells whether there is a next page
    const found = await this.findPublicEvents(
      filters,
      { sort, after, limit: keep ? SCAN_LIMIT : limit + 1 },
      now,
    );
    const shown = found.events.map(roundDistance);
    const kept = keep ? await keep(shown) : shown;
    const events = kept.slice(0, limit);
    const last = events[events.length - 1];
    return {
      events: await this.withRatings(filters, events),
      nextCursor:
        last && kept.length > limit
          ? // from the event as found: the cursor needs the exact distance
            encodeCursor(
              found.positionOf(
                found.events.find((event) => event.id === last.id)!,
              ),
            )
          : null,
    };
  }

  private async withRatings(
    filters: PublicEventFilters,
    events: PublicEvent[],
  ): Promise<PublicEvent[]> {
    return filters.past ? this.withEventRatings(events) : events;
  }

  /** Each past event with its average rating; without ratings the count is 0. */
  private async withEventRatings<T extends PublicEvent>(
    events: T[],
  ): Promise<T[]> {
    const ratings = await this.eventRepository.eventRatings(
      events.map((event) => event.id),
    );
    return events.map((event) => ({
      ...event,
      rating: ratings.get(event.id) ?? { average: null, count: 0 },
    }));
  }

  private async findPublicEvents(
    filters: PublicEventFilters,
    {
      sort = 'date',
      limit = PUBLIC_EVENTS_LIMIT,
      after,
    }: { sort?: PublicEventSort; limit?: number; after?: EventCursor } = {},
    now: Date = new Date(),
  ): Promise<{
    events: PublicEvent[];
    positionOf: (event: PublicEvent) => EventCursor;
  }> {
    const { q, point, radiusKm } = filters;
    // a past event has no places left to fill: Proběhlé ignores occupancy (review #323)
    const capacity = filters.past ? undefined : filters.capacity;
    const isSearch = Boolean(q?.trim());
    const positionOf =
      (interest?: ReadonlyMap<string, number> | null) =>
      (event: PublicEvent): EventCursor => ({
        isPromoted: isPromotingList(filters) && event.isPromoted,
        key:
          sort === 'popular'
            ? (interest?.get(event.id) ?? 0)
            : sort === 'distance'
              ? (event.distanceKm ?? 0)
              : 0,
        startsAt: event.startsAt,
        id: event.id,
      });
    if (!capacity && !isSearch && !radiusKm && sort === 'date') {
      const events = await this.eventRepository.findPublicEvents({
        filters,
        now,
        limit,
        after,
      });
      return {
        events: withDistance(events, point),
        positionOf: positionOf(),
      };
    }
    // The capacity filter compares approved participations with the minimum and
    // maximum, interest counts waiting requests too, the search ignores
    // diacritics and the circle needs the exact distance (#57); the event query
    // can do none of it. Filter and rank first, then cut, or matching, popular
    // and near events could fall behind the limit.
    const [events, interest] = await Promise.all([
      this.eventRepository.findPublicEvents({
        filters,
        now,
        limit: SCAN_LIMIT,
      }),
      sort === 'popular'
        ? this.eventRepository.countInterest(filters, now)
        : null,
    ]);
    const matching = withDistance(events, point).filter(
      (event) =>
        (!capacity || matchesCapacity(event.capacity, capacity)) &&
        (!isSearch || matchesSearch(event, q!)) &&
        (!radiusKm ||
          (event.distanceKm !== null && event.distanceKm <= radiusKm)),
    );
    const ordered = interest
      ? rankByInterest(matching, interest)
      : sort === 'distance'
        ? byDistance(matching)
        : matching;
    // topped events stay on top whatever the order (#69), in a list with a place only: without
    // one the nearest events of an empty locality (#299) would start with far topped ones
    const position = positionOf(interest);
    const listed = isPromotingList(filters) ? promotedFirst(ordered) : ordered;
    return {
      events: (after
        ? listed.filter((event) =>
            isAfterCursor(position(event), after, {
              sort,
              past: filters.past,
            }),
          )
        : listed
      ).slice(0, limit),
      positionOf: position,
    };
  }

  /** The ids of the events the user saved, for the cards' bookmark (#80). */
  async getSavedEventIds(userId: string): Promise<string[]> {
    return this.eventRepository.findSavedEventIds(userId);
  }

  /**
   * „Podobné akce“ under an event's detail (#351): upcoming events of the same activity, then
   * of the same category, each by distance from this event's place, at most
   * `SIMILAR_EVENTS_SHOWN`. The list's own rules apply — no cancelled or past event, none of a
   * group that blocked the viewer (#63) — and besides the public ones the members-only events
   * of the viewer's groups, so nothing is shown that the viewer couldn't open. The event itself
   * answers as its detail: 404 unknown, hidden or deleted, 401/403 a members-only one outside
   * its group.
   */
  async getSimilarEvents(
    eventId: string,
    viewerId: string | null,
    now: Date = new Date(),
  ): Promise<PublicEvent[]> {
    // the detail's own 404, 401 and 403 MEMBERS_ONLY: nothing about a members-only event, not even
    // its activity, leaves to who may not open it; the superadmin sees it as on the detail (#308)
    const { event } = await this.findVisibleEvent(eventId, viewerId, now, {
      asModerator: true,
    });
    // a deactivated event offers no alternatives, to the superadmin neither
    if (event.status === 'hidden') {
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    }
    const source: SimilarSource = {
      id: event.id,
      activityId: event.activity.id,
      categoryId: event.activity.category.id,
      lat: event.lat,
      lng: event.lng,
    };
    const filters: PublicEventFilters = {
      activityIds: [source.activityId],
      categoryIds: [source.categoryId],
      point: { lat: source.lat, lng: source.lng },
      viewerId: viewerId ?? undefined,
      // a members-only event only for the members of its group (#351)
      membersOnlyOfViewer: true,
    };
    const scan = async (radiusKm?: number): Promise<PublicEvent[]> =>
      (
        await this.findPublicEvents(
          { ...filters, radiusKm },
          { sort: 'distance', limit: SCAN_LIMIT },
          now,
        )
      ).events;
    // every detail asks this, so first only the events near it, which the database narrows by
    // their box; the whole category only when those don't settle the answer (the same result)
    const near = await scan(SIMILAR_NEAR_KM);
    const candidates = isSettledNear(source, near) ? near : await scan();
    return pickSimilarEvents(source, candidates, SIMILAR_EVENTS_SHOWN).map(
      roundDistance,
    );
  }

  /**
   * A tab of „Moje akce“ (B-035), soonest first. Personal lists stay short;
   * the limit only bounds the query.
   */
  async getMyEvents(
    userId: string,
    tab: MyEventsTab,
    now: Date = new Date(),
  ): Promise<MyEvent[]> {
    const events = await this.eventRepository.findMyEvents({
      tab,
      userId,
      now,
      limit: MY_EVENTS_LIMIT,
    });
    if (tab !== 'past') return events;
    // „Příště“ (#548) for the events I went to, not the ones I ran
    const nextEvents = await this.findNextEvents(
      events.filter(
        (event) =>
          event.status === 'published' &&
          event.myParticipation === 'approved' &&
          event.organizer.id !== userId,
      ),
      userId,
      now,
    );
    return events.map((event) => ({
      ...event,
      nextEvent: nextEvents.get(event.id) ?? null,
    }));
  }

  /**
   * A group's upcoming and past events for its page (B-055, Figma A-08e),
   * for visitors too. Members-only events only for an active member or
   * admin; `viewerId` is the session's user.
   */
  /**
   * The signed-in viewer's own role on each event of a list (QA-06): who
   * organizes it from the event, places and requests in one query for the
   * whole list – never one per event. A visitor gets the events as they are.
   */
  async withViewerRoles<T extends PublicEvent>(
    events: T[],
    viewerId: string | null,
  ): Promise<T[]> {
    if (!viewerId || events.length === 0) return events;
    const participations = await this.eventRepository.findViewerParticipations(
      events.map((event) => event.id),
      viewerId,
    );
    return events.map((event) => ({
      ...event,
      viewerRole: viewerRoleOf(
        event.organizer.id === viewerId,
        participations.get(event.id),
      ),
    }));
  }

  async getGroupEvents(
    groupId: string,
    viewerId: string | null,
    now: Date = new Date(),
  ): Promise<GroupEvents> {
    const [exists, standing] = await Promise.all([
      this.eventRepository.groupExists(groupId),
      viewerId
        ? this.eventRepository.findGroupStanding(groupId, viewerId)
        : null,
    ]);
    // no such group: 404 as on its page, not two empty lists (QA-A067)
    if (!exists)
      throw new NotFoundException({
        code: 'GROUP_NOT_FOUND',
        message: 'Skupina neexistuje',
      });
    // a group that blocked the viewer shows them none of its events (#63)
    if (standing === 'blocked') {
      return { upcoming: [], past: [], membersOnlyUpcoming: 0 };
    }
    const includeMembersOnly = standing === 'admin' || standing === 'member';
    const query = {
      groupId,
      includeMembersOnly,
      now,
      limit: GROUP_EVENTS_LIMIT,
    };
    const [upcoming, past, membersOnlyUpcoming] = await Promise.all([
      this.eventRepository.findGroupEvents({ ...query, when: 'upcoming' }),
      this.eventRepository.findGroupEvents({ ...query, when: 'past' }),
      includeMembersOnly
        ? Promise.resolve(0)
        : this.eventRepository.countMembersOnlyUpcoming(groupId, now),
    ]);
    // one query for both sections; `past` holds only what the viewer may see, so do its ratings
    const withRoles = await this.withViewerRoles(
      [...upcoming, ...(await this.withEventRatings(past))],
      viewerId,
    );
    return {
      upcoming: withRoles.slice(0, upcoming.length),
      past: withRoles.slice(upcoming.length),
      membersOnlyUpcoming,
    };
  }

  /**
   * One event for its detail page (B-026), for visitors too: a shared link
   * opens without signing in. Unknown, hidden and deleted events are 404.
   * A members-only event is 401 for a visitor, who signs in and comes back,
   * and 403 MEMBERS_ONLY with just the `groupId` for a signed-in user outside
   * the group, so the app can show the way into the group (A-05i, review
   * #215): nothing else about the event leaves.
   *
   * The names of who is coming go only to the organizer, an approved
   * participant and the group's members and admins (#174); everyone else
   * gets `participants: null` and sees the occupancy. `canManage` tells the
   * organizer and the group's admins apart (B-055). `viewerId` is always
   * the session's user, never something from the request.
   *
   * The superadmin (#308) sees every event, a deactivated (`hidden`) one and
   * a members-only one too, with `canModerate`, and may edit it (`canEdit`)
   * as its organizer would; everyone else, the organizer included, gets 404
   * for a deactivated event.
   */
  async getEventDetail(
    id: string,
    viewerId: string | null,
    now: Date = new Date(),
  ): Promise<EventDetailView> {
    const { event, viewer, isAdmin } = await this.findVisibleEvent(
      id,
      viewerId,
      now,
      { asModerator: true },
    );
    const [
      participants,
      hiddenReason,
      hiddenGroup,
      saved,
      isOnWaitlist,
      nextEvents,
      hasNotifiedPast,
      placement,
    ] = await Promise.all([
      canSeeParticipants(viewer)
        ? this.eventRepository.findApprovedParticipants(event.id)
        : null,
      // only the superadmin gets a deactivated event, and why (review #380)
      isAdmin && event.status === 'hidden'
        ? this.eventRepository.findHideReason(event.id)
        : null,
      // and whether its group is deactivated too: then only the group brings it back (review #706)
      isAdmin && viewerId && event.status === 'hidden' && event.group
        ? this.eventRepository.findGroupForEvent(event.group.id, viewerId)
        : null,
      viewerId ? this.eventRepository.isEventSaved(event.id, viewerId) : false,
      viewerId ? this.eventRepository.isOnWaitlist(event.id, viewerId) : false,
      // „Příště“ (#548): for who went to it, once it is over; not its organizer
      viewerId &&
      viewer?.participation === 'approved' &&
      !viewer.isOrganizer &&
      event.status === 'published' &&
      isEventOver(event, now)
        ? this.findNextEvents([event], viewerId, now)
        : null,
      // „Dát vědět lidem z minula“ only once (review #735): who runs the past event needs to know
      canManageEvent(viewer) &&
      event.status === 'published' &&
      isEventOver(event, now)
        ? this.eventRepository.hasNotifiedPast(event.id)
        : false,
      // until when it is topped and promoted: only for who pays for it, not a fellow admin
      viewer?.isOrganizer && event.status === 'published'
        ? this.eventRepository.findPlacement(event.id, now)
        : null,
    ]);
    // someone who withdrew is simply not in
    const mine = viewer?.participation ?? null;
    const myParticipation = mine === 'withdrawn' ? null : mine;
    return {
      ...event,
      emailOnJoin: viewer?.isOrganizer ? event.emailOnJoin : null,
      participants,
      myParticipation,
      isOnWaitlist,
      viewerSignedIn: viewer !== null,
      canManage: canManageEvent(viewer),
      canEdit: canManageEvent(viewer) || isAdmin,
      canModerate: isAdmin,
      hasNotifiedPast,
      hiddenReason,
      hiddenWithGroup: hiddenGroup?.status === 'hidden',
      saved,
      nextEvent: nextEvents?.get(event.id) ?? null,
      promotedUntil: placement?.promotedUntil ?? null,
      recommendedUntil: placement?.recommendedUntil ?? null,
    };
  }

  /**
   * The link preview's page for crawlers (#511): a public event's title, start, place,
   * occupancy and photo; the site's generic preview for anything else (`eventPreviewHtml`).
   * Looked up without a viewer: a crawler has no session, and what it gets is cached for others.
   */
  async getLinkPreview(
    id: string,
    frontendUrl: string,
    now: Date = new Date(),
  ): Promise<string> {
    const event = EVENT_ID_PATTERN.test(id)
      ? await this.eventRepository.findEventDetail(id, now)
      : null;
    return eventPreviewHtml({ id, event, frontendUrl, now });
  }

  /**
   * The picture of that preview (N44): the card drawn over the event's photo, JPEG 1200 × 630.
   * Only for an event the preview names (public, published or cancelled); 404 otherwise. The
   * event is read on every request, so a kept picture is never given out once it isn't public.
   */
  async getLinkPreviewImage(
    id: string,
    frontendUrl: string,
    now: Date = new Date(),
  ): Promise<Made> {
    const event = await this.findPreviewable(id, now);
    const { waited, ...image } = await this.previewCards.card(
      id,
      previewCardFacts(event, now),
      { imageKey: event.imageKey, activitySlug: event.activity.slug },
      frontendUrl,
    );
    // drawing can take seconds, and the event may have stopped being public meanwhile
    if (waited) await this.findPreviewable(id, now);
    return image;
  }

  private async findPreviewable(id: string, now: Date): Promise<EventDetail> {
    const event = EVENT_ID_PATTERN.test(id)
      ? await this.eventRepository.findEventDetail(id, now)
      : null;
    if (!event || !isPreviewable(event)) {
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    }
    return event;
  }

  /**
   * The event's messages from its organizer (#176), newest first, for
   * whoever sees „Kdo jde“ (#174); anyone else gets 403. The organizer of a
   * published event also learns how many they may still send today. A
   * cancelled event's messages stay readable.
   */
  async getMessages(
    eventId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<EventMessages> {
    const { event, viewer } = await this.findVisibleEvent(eventId, userId, now);
    if (!canReadMessages(viewer)) {
      throw new ForbiddenException({
        code: 'NOT_PARTICIPANT',
        message: 'Zprávy od organizátora vidí jen ti, kdo na akci jdou.',
      });
    }
    const [messages, total, remainingToday] = await Promise.all([
      this.eventRepository.findMessages(eventId, MESSAGES_SHOWN),
      this.eventRepository.countMessages(eventId),
      canSendMessages(event, viewer)
        ? this.eventRepository
            .countMessagesSince(eventId, startOfPragueDayOf(now))
            .then(remainingMessages)
        : null,
    ]);
    return { messages, total, remainingToday };
  }

  /**
   * „Napsat účastníkům“ (B-042, #176, Figma D-04): only the organizer of a
   * published event, at most MESSAGES_PER_DAY in a Prague calendar day.
   * Every approved participant gets it by e-mail, not the organizer.
   */
  async sendMessage(
    eventId: string,
    userId: string,
    input: MessageInput,
    now: Date = new Date(),
  ): Promise<EventMessage> {
    // 404, or 403 MEMBERS_ONLY for a members-only event outside the group
    const { event, viewer } = await this.findVisibleEvent(eventId, userId, now);
    if (!viewer?.isOrganizer) {
      throw new ForbiddenException({
        code: 'NOT_ORGANIZER',
        message: 'Účastníkům může napsat jen organizátor akce.',
      });
    }
    // fail fast; checked again under the lock
    if (!canSendMessages(event, viewer))
      throw messageRefused('EVENT_CANCELLED');
    const result = await this.eventRepository.createMessage(
      eventId,
      userId,
      input,
      startOfPragueDayOf(now),
      decideMessage,
    );
    if (!result)
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    if (!result.ok) throw messageRefused(result.refusal);
    // after the write: the participants get the e-mail, the organizer doesn't wait for it
    this.notifications.notify({
      type: 'event-message',
      eventId,
      messageId: result.message.id,
    });
    return result.message;
  }

  /**
   * Creates an event of the signed-in user (B-021). The organizer is always
   * `organizerId` from the session, never something from the request body.
   * A group's event (B-055) is created by any active admin of an active
   * group, with the group's activity; only it may be members-only.
   * Returns the new event as its detail shows it to the organizer.
   */
  async createEvent(
    event: NewEvent,
    organizerId: string,
    now: Date = new Date(),
    notifyPastOf?: string,
    requirePlusForMembersOnly = false,
  ): Promise<EventDetailView> {
    // a date in the past can't be saved (the DTO can't know „now“ in tests)
    if (event.startsAt <= now) {
      // shown as they are in the form, so in Czech (like the groups service)
      throw new BadRequestException({
        code: 'INVALID_START',
        message: 'Termín musí být v budoucnosti.',
      });
    }
    // nor years ahead, nor for weeks (QA-A029)
    const datesProblem =
      startAheadProblem(event.startsAt, now) ??
      durationProblem(event.startsAt, event.endsAt);
    if (datesProblem)
      throw new BadRequestException({
        code: 'INVALID_DATES',
        message: datesProblem,
      });
    const refs = await this.eventRepository.catalogRefsExist(
      event.activityId,
      event.localityId,
    );
    const problems = [
      refs.activity ? null : 'Neznámá aktivita.',
      refs.locality ? null : 'Neznámá lokalita.',
    ].filter((problem): problem is string => problem !== null);
    if (problems.length > 0) {
      throw new BadRequestException({
        code: refs.activity ? 'UNKNOWN_LOCALITY' : 'UNKNOWN_ACTIVITY',
        message: problems.join(' '),
      });
    }
    await this.assertCanCreateFor(event, organizerId);
    if (notifyPastOf !== undefined) {
      await this.assertCanNotifyPastOf(notifyPastOf, organizerId, now);
    }

    const created = await this.eventRepository.createEvent(
      event,
      organizerId,
      now,
      requirePlusForMembersOnly,
    );
    if (!created.ok) {
      if (created.refusal === 'CREDIT_SOURCE_CHANGED') {
        throw new ConflictException({
          code: created.refusal,
          message:
            'Tarif Plus už není aktivní. Akce se nezveřejnila. Zkontroluj, kdo ji uvidí, a zkus to znovu.',
        });
      }
      // GROUP_INACTIVE: deactivated between the check and the write (e.g. in another tab)
      throw created.refusal === 'PLUS_REQUIRED'
        ? plusRequired()
        : groupInactive();
    }
    const { id } = created;
    if (
      notifyPastOf !== undefined &&
      // once per past event, also with two new events at once (review #735)
      (await this.eventRepository.claimPastNotify(notifyPastOf, now))
    ) {
      // after the write, never failing it: who went last time hears of the next one (QA-A062)
      this.notifications.notify({
        type: 'event-repeated',
        eventId: id,
        fromEventId: notifyPastOf,
      });
    }
    return this.getEventDetail(id, organizerId, now);
  }

  /**
   * The organizer cancels the event, with a reason (B-028, #52). The event is
   * not deleted: it leaves the list and the map, and its detail stays
   * reachable with the „Zrušeno“ label. The app never cancels on its own,
   * not even when the minimum isn't reached.
   */
  async cancelEvent(
    id: string,
    userId: string,
    reason: string,
    now: Date = new Date(),
  ): Promise<EventDetailView> {
    const event = await this.getEventDetail(id, userId, now); // 404 or MEMBERS_ONLY first
    this.assertCanManage(event, 'Akci může zrušit jen její organizátor.');
    this.assertCancellable(event, now);
    if (await this.eventRepository.cancelEvent(id, reason, now)) {
      // only the cancel that wrote tells the participants (#177)
      this.notifications.notify({
        type: 'event-cancelled',
        eventId: id,
        byUserId: userId,
      });
    } else {
      // changed between the check and the write (e.g. cancelled in another tab)
      this.assertCancellable(await this.getEventDetail(id, userId, now), now);
    }
    return this.getEventDetail(id, userId, now);
  }

  /**
   * Cancels every upcoming event the user organizes, when the account is
   * deleted (B-080, #64). The same cancellation as `cancelEvent`: the
   * participants of a published one hear of it with the reason (#177); one
   * the superadmin deactivated is cancelled quietly, nobody could see it.
   * Returns the ids of the events cancelled.
   */
  async cancelOrganizedEvents(
    organizerId: string,
    reason: string,
    now: Date = new Date(),
  ): Promise<string[]> {
    const cancelled: string[] = [];
    for (const event of await this.eventRepository.findUpcomingOrganized(
      organizerId,
      now,
    )) {
      if (event.status === 'hidden') {
        if (await this.eventRepository.cancelHiddenEvent(event.id, reason, now))
          cancelled.push(event.id);
        continue;
      }
      if (await this.eventRepository.cancelEvent(event.id, reason, now)) {
        this.notifications.notify({
          type: 'event-cancelled',
          eventId: event.id,
        });
        cancelled.push(event.id);
      }
    }
    return cancelled;
  }

  /**
   * The organizer changes the event (B-028, #41), until it starts. The
   * maximum can't go below the people who already have a place, and the end
   * moves with the start; the activity and the way of joining can't change
   * at all (the DTO doesn't take them).
   */
  async updateEvent(
    id: string,
    userId: string,
    changes: EventChanges,
    now: Date = new Date(),
    expectedUpdatedAt?: Date,
  ): Promise<EventDetailView> {
    const event = await this.getEventDetail(id, userId, now); // 404 or MEMBERS_ONLY first
    // the organizer, a group's admins and the superadmin (#308), by the same rules
    this.assertCanEdit(event, 'Upravit akci může jen její organizátor.');
    // fail fast, before the field checks; checked again under the lock
    const refusal = lifecycleRefusal(event, now);
    if (refusal) throw updateRefused(refusal);
    if (changes.startsAt && changes.startsAt <= now) {
      throw new BadRequestException({
        code: 'INVALID_START',
        message: 'Termín musí být v budoucnosti.',
      });
    }
    // the length is decided under the lock (decideUpdate), with the stored end
    if (changes.startsAt) {
      const datesProblem = startAheadProblem(changes.startsAt, now);
      if (datesProblem)
        throw new BadRequestException({
          code: 'INVALID_DATES',
          message: datesProblem,
        });
    }
    if (changes.localityId) {
      const refs = await this.eventRepository.catalogRefsExist(
        event.activity.id,
        changes.localityId,
      );
      if (!refs.locality)
        throw new BadRequestException({
          code: 'UNKNOWN_LOCALITY',
          message: 'Neznámá lokalita.',
        });
    }
    // the e-mail for each sign-up goes to the organizer alone: another admin's choice isn't theirs (#86)
    const { emailOnJoin, ...others } = changes;
    const allowed =
      emailOnJoin !== undefined && event.emailOnJoin !== null
        ? { ...others, emailOnJoin }
        : others;
    const decision = await this.eventRepository.updateEvent(
      id,
      (state) => decideUpdate(state, allowed, now, expectedUpdatedAt),
      now,
    );
    if (!decision)
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    if (!decision.ok) throw updateRefused(decision.refusal);
    const updated = await this.getEventDetail(id, userId, now);
    // a new title or a higher maximum is nobody's news; time and place are (#177)
    const change = summarizeChange(event, updated);
    if (change) {
      this.notifications.notify({
        type: 'event-changed',
        eventId: id,
        change,
        byUserId: userId,
      });
    }
    // but the waiting get a freed place or hear of it: a higher
    // maximum, or fewer people off the app (#556)
    if (
      decision.assigned.length > 0 ||
      freesPlace(
        {
          maxParticipants: event.maxParticipants,
          offAppCount: event.capacity.offAppCount,
        },
        allowed,
      )
    ) {
      this.notifyOfFreedPlace({ eventId: id, assigned: decision.assigned });
    }
    return updated;
  }

  /**
   * The organizer's own image of the event (#77): sets or, with `null`,
   * removes it, then the activity's photo shows again. Whoever may edit the
   * event may (the organizer, a group's admins), until it starts, as an edit.
   * The file is checked by its content: JPEG, PNG or WebP, at most 5 MB.
   * Nobody is told: a new picture is nobody's news (#177).
   */
  async setEventImage(
    id: string,
    userId: string,
    file: Uint8Array | null,
    now: Date = new Date(),
  ): Promise<EventDetailView> {
    const event = await this.getEventDetail(id, userId, now); // 404 or MEMBERS_ONLY first
    // part of editing the event: the superadmin too (#308)
    this.assertCanEdit(event, 'Obrázek akce může změnit jen její organizátor.');
    const refusal = lifecycleRefusal(event, now);
    if (refusal) throw updateRefused(refusal);
    let image: NewImage | null = null;
    if (file) {
      const check = await prepareImage(file);
      if (!check.ok)
        throw new BadRequestException({
          code: 'INVALID_IMAGE',
          message: check.message,
        });
      image = check.image;
    }
    const result = await this.eventRepository.replaceImage(id, image, (state) =>
      lifecycleRefusal(state, now),
    );
    if (!result)
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    if (!result.ok) throw updateRefused(result.refusal);
    return this.getEventDetail(id, userId, now);
  }

  /**
   * Who is in and who is waiting, for the organizer's management page
   * (B-033, #43, #53); anyone else gets 403. A cancelled or past event too:
   * the organizer may still want to know who was coming.
   */
  async getParticipants(
    eventId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<EventManagementView> {
    const event = await this.getEventDetail(eventId, userId, now); // 404 or MEMBERS_ONLY first
    this.assertCanManage(
      event,
      'Účastníky akce spravuje jen její organizátor.',
    );
    return {
      participants: event.participants ?? [],
      requests: await this.eventRepository.findPendingRequests(eventId),
    };
  }

  /**
   * The organizer approves or rejects waiting requests (B-033, #53), all of
   * them or none: approving past the free places is 409 EVENT_FULL and
   * changes nothing. Returns the management lists as they are now.
   */
  async decideRequests(
    eventId: string,
    userId: string,
    requesterIds: string[],
    decision: 'approve' | 'reject',
    now: Date = new Date(),
  ): Promise<EventManagementView> {
    const event = await this.getEventDetail(eventId, userId, now); // 404 or MEMBERS_ONLY first
    this.assertCanManage(
      event,
      'Žádosti o účast vyřizuje jen organizátor akce.',
    );
    // the places read under the lock, to say why a bulk approval didn't fit (#60)
    let free = 0;
    const result = await this.eventRepository.decideRequests(
      eventId,
      [...new Set(requesterIds)],
      decision === 'approve' ? 'approved' : 'rejected',
      (state) => {
        if (state.maxParticipants !== null) {
          free = Math.max(
            0,
            state.maxParticipants - state.approvedCount - state.offAppCount,
          );
        }
        return decideRequests(state, decision, now);
      },
      now,
    );
    if (!result)
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    if (!result.ok) {
      const count = new Set(requesterIds).size;
      if (result.refusal === 'EVENT_FULL' && count > 1) {
        throw new ConflictException({
          code: result.refusal,
          message: `Tolik volných míst na akci není (volných: ${free}, vybraných žádostí: ${count}). Neschválila se žádná.`,
        });
      }
      throw refused(result.refusal);
    }
    this.notifications.notify({
      type: 'request-decided',
      eventId,
      userIds: [...new Set(requesterIds)],
      outcome: decision === 'approve' ? 'approved' : 'rejected',
    });
    return this.getParticipants(eventId, userId, now);
  }

  /**
   * Who manages the event removes a participant (B-033, #60): the place is
   * free again and they can't join this event any more. Not the organizer nor
   * oneself: they leave on the detail. Returns the management lists.
   */
  async removeParticipant(
    eventId: string,
    userId: string,
    participantId: string,
    now: Date = new Date(),
  ): Promise<EventManagementView> {
    const event = await this.getEventDetail(eventId, userId, now); // 404 or MEMBERS_ONLY first
    this.assertCanManage(event, 'Účastníky odebírá jen organizátor akce.');
    if (participantId === userId || participantId === event.organizer.id) {
      throw new ConflictException({
        code: 'CANNOT_REMOVE',
        message: 'Organizátora ani sebe odebrat nejde.',
      });
    }
    const result = await this.eventRepository.removeParticipant(
      eventId,
      participantId,
      (state) => decideRemove(state, now),
      now,
    );
    if (!result)
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    if (!result.ok) {
      throw new ConflictException({
        code: result.refusal,
        message: REMOVAL_REFUSAL_MESSAGES[result.refusal],
      });
    }
    this.notifications.notify({
      type: 'participant-removed',
      eventId,
      participantId,
    });
    // a group admin removed them: the organizer hears of the free place, as
    // when someone leaves (their own removals are no news to them)
    if (userId !== event.organizer.id) {
      this.notifications.notify({
        type: 'participant-left',
        eventId,
        participantId,
        reason: 'removed',
      });
    }
    this.notifyOfFreedPlace({ eventId, assigned: result.assigned });
    return this.getParticipants(eventId, userId, now);
  }

  private notifyOfFreedPlace(place: FreedPlace): void {
    for (const news of freedPlaceNews(place)) this.notifications.notify(news);
  }

  /**
   * The organizer, or for a group's event any of its admins (B-055); the
   * message speaks of the organizer, which a group's event has in the group.
   */
  private assertCanManage(event: EventDetailView, message: string): void {
    if (!event.canManage) {
      throw new ForbiddenException({ code: 'NOT_ORGANIZER', message });
    }
  }

  /**
   * „Dát vědět lidem z minula“ (QA-A062, as Partiful's „Invite past guests“): only from an event
   * the creator runs (its organizer or, for a group's, an admin) and that is over — its people
   * are the ones from last time, not those still to come. A cancelled one never took place, so
   * „minule to bylo i s tebou“ wouldn't be true (as „Příště“, #548).
   */
  private async assertCanNotifyPastOf(
    fromEventId: string,
    userId: string,
    now: Date,
  ): Promise<void> {
    const source = await this.getEventDetail(fromEventId, userId, now);
    this.assertCanManage(
      source,
      'Lidem z minula dá vědět jen ten, kdo minulou akci pořádal.',
    );
    if (source.status !== 'published' || !isEventOver(source, now)) {
      throw new BadRequestException({
        code: 'PAST_EVENT_REQUIRED',
        message: 'Lidem z minula jde dát vědět jen u akce, která už proběhla.',
      });
    }
    // else one past event lets its people be messaged again and again, past the daily limit of
    // messages to participants (review #735)
    if (source.hasNotifiedPast) {
      throw new BadRequestException({
        code: 'PAST_PARTICIPANTS_ALREADY_TOLD',
        message: 'Lidem z téhle akce už o další akci upozornění přišlo.',
      });
    }
  }

  private assertCanEdit(event: EventDetailView, message: string): void {
    if (!event.canEdit) {
      throw new ForbiddenException({ code: 'NOT_ORGANIZER', message });
    }
  }

  private async assertCanCreateFor(
    event: NewEvent,
    userId: string,
  ): Promise<void> {
    if (!event.groupId) {
      if (event.visibility === 'members') {
        throw new BadRequestException({
          code: 'MEMBERS_ONLY_NEEDS_GROUP',
          message: 'Jen pro členy může být jen akce skupiny.',
        });
      }
      return;
    }
    const group = await this.eventRepository.findGroupForEvent(
      event.groupId,
      userId,
    );
    if (!group)
      throw new BadRequestException({
        code: 'UNKNOWN_GROUP',
        message: 'Neznámá skupina.',
      });
    // fail fast; checked again under the group's lock when writing
    if (group.status !== 'active') throw groupInactive();
    if (group.role !== 'admin') {
      throw new ForbiddenException({
        code: 'NOT_GROUP_ADMIN',
        message: 'Akci skupiny zakládá jen její správce.',
      });
    }
    // the form locks the activity to the group's; the server holds to it too
    if (event.activityId !== group.activityId) {
      throw new BadRequestException({
        code: 'GROUP_ACTIVITY_MISMATCH',
        message: 'Akce skupiny má aktivitu skupiny.',
      });
    }
  }

  private assertCancellable(
    event: Pick<EventDetail, 'status' | 'startsAt' | 'endsAt'>,
    now: Date,
  ): void {
    if (event.status === 'cancelled') {
      throw new ConflictException({
        code: 'EVENT_CANCELLED',
        message: 'Akce už je zrušená.',
      });
    }
    if (event.startsAt <= now) {
      throw new ConflictException({
        code: 'EVENT_STARTED',
        message: 'Akce už začala, zrušit ji nejde.',
      });
    }
  }

  /**
   * Joins the event (B-031): at once without approval, and the organizer
   * always; with approval as a request (#53). Refusals are 409 with a code.
   * Returns the detail as the user now sees it.
   */
  async join(
    eventId: string,
    userId: string,
    message: string | null = null,
    now: Date = new Date(),
  ): Promise<EventDetailView> {
    // 404, or 403 MEMBERS_ONLY for a members-only event outside the group;
    // not as the superadmin's detail (#308): seeing an event lets nobody in
    await this.findVisibleEvent(eventId, userId, now);
    const decision = await this.eventRepository.join(
      eventId,
      userId,
      message,
      (state) => decideJoin(state, now),
    );
    if (!decision)
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    if (!decision.ok) throw refused(decision.refusal);
    // a request waits for the organizer, who hears of it (#177); a place at once too (#86)
    if (decision.status === 'pending') {
      this.notifications.notify({
        type: 'request-received',
        eventId,
        applicantId: userId,
        message,
      });
    } else {
      this.notifications.notify({
        type: 'participant-joined',
        eventId,
        participantId: userId,
      });
    }
    return this.getEventDetail(eventId, userId, now);
  }

  /**
   * Leaves the event or withdraws a request, before it starts; the place is
   * free again. The organizer hears of a participant leaving (#177), not of a
   * request being withdrawn: that one just disappears from their list.
   */
  async leave(
    eventId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<EventDetailView> {
    await this.getEventDetail(eventId, userId, now);
    // the status read under the row lock: an approval just before leaving
    // still tells the organizer
    let leftStatus: ParticipationStatus | null = null;
    const decision = await this.eventRepository.leave(
      eventId,
      userId,
      (state) => {
        leftStatus = state.existingStatus;
        return decideLeave(state, now);
      },
      now,
    );
    if (!decision)
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    if (!decision.ok) throw refused(decision.refusal);
    if (leftStatus === 'approved') {
      this.notifications.notify({
        type: 'participant-left',
        eventId,
        participantId: userId,
      });
      // whoever waits for the place gets it or hears it is free
      this.notifyOfFreedPlace({ eventId, assigned: decision.assigned });
    }
    return this.getEventDetail(eventId, userId, now);
  }

  /**
   * Saves the event for later (PO-07, #546): a bookmark in Moje › Uložené,
   * no place, not counted in the occupancy, and the organizer doesn't see it.
   * Only an event the user may see (404, 403 MEMBERS_ONLY as the detail; not
   * as the superadmin's read: seeing a hidden event grants nothing), and not
   * a cancelled or past one: there's nothing left to come back to, and
   * Uložené wouldn't list it. Saving again changes nothing.
   */
  async saveEvent(
    eventId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<EventDetailView> {
    const { event } = await this.findVisibleEvent(eventId, userId, now);
    if (event.status === 'cancelled') {
      throw new ConflictException({
        code: 'EVENT_CANCELLED',
        message: 'Zrušenou akci uložit nejde.',
      });
    }
    if (isEventOver(event, now)) {
      throw new ConflictException({
        code: 'EVENT_OVER',
        message: 'Proběhlou akci uložit nejde.',
      });
    }
    await this.eventRepository.saveEvent(eventId, userId);
    return this.getEventDetail(eventId, userId, now);
  }

  /**
   * Forgets a saved event (#546), whatever its state: removing a bookmark is
   * always fine, one that wasn't saved too. Then the detail as the user sees
   * it – 404 or 403 for an event they can't see (any more), which still
   * removes the bookmark.
   */
  async unsaveEvent(
    eventId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<EventDetailView> {
    await this.eventRepository.unsaveEvent(eventId, userId);
    return this.getEventDetail(eventId, userId, now);
  }

  /**
   * Waits for a place on a full event (PO-08, #547): not a participation, it
   * takes no place and counts nowhere. Allowed exactly when joining is
   * refused only because the event is full (`decideWaitlist`); waiting again
   * changes nothing. When a place frees up, everyone waiting hears of it and
   * whoever joins first has it – by the usual rules, a request with approval.
   * Returns the detail as the user now sees it.
   */
  async joinWaitlist(
    eventId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<EventDetailView> {
    // the same 404 and 403 MEMBERS_ONLY as joining: seeing an event lets nobody wait
    const { viewer } = await this.findVisibleEvent(eventId, userId, now);
    // a group admin manages it like the organizer: raises the maximum (review #550)
    const canManage = canManageEvent(viewer);
    const decision = await this.eventRepository.joinWaitlist(
      eventId,
      userId,
      (state) => decideWaitlist(state, now, canManage),
    );
    if (!decision)
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    if (!decision.ok) throw waitlistRefused(decision.refusal);
    return this.getEventDetail(eventId, userId, now);
  }

  /** Stops waiting for a place (PO-08); nothing happens when the user wasn't waiting. */
  async leaveWaitlist(
    eventId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<EventDetailView> {
    await this.getEventDetail(eventId, userId, now); // 404 or MEMBERS_ONLY first
    await this.eventRepository.leaveWaitlist(eventId, userId);
    return this.getEventDetail(eventId, userId, now);
  }

  /**
   * The event and who is looking at it, once the viewer may see it at all:
   * unknown, hidden and deleted events are 404, a members-only event outside
   * the group 401/403 (see `getEventDetail`). Who the viewer is comes first,
   * before the 404 decision: one membership lookup serves both canView and
   * what the viewer may see. Keep the two together.
   *
   * `asModerator` is the detail page's read (#308): the superadmin then sees
   * a hidden and a members-only event too. Actions that let someone in
   * (joining) never pass it, so seeing an event grants nothing.
   */
  private async findVisibleEvent(
    id: string,
    viewerId: string | null,
    now: Date,
    { asModerator = false }: { asModerator?: boolean } = {},
  ): Promise<{ event: EventDetail; viewer: EventViewer; isAdmin: boolean }> {
    const event = await this.eventRepository.findEventDetail(id, now);
    // a cancelled event stays reachable, with its reason (#52)
    if (!event || event.status === 'deleted') {
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    }
    const [viewer, isAdmin] = viewerId
      ? await Promise.all([
          this.viewerOf(event, viewerId),
          this.eventRepository.isAdmin(viewerId),
        ])
      : [null, false];
    const moderating = asModerator && isAdmin;
    // the same 404 as an unknown event: nobody learns a hidden one exists
    if (event.status === 'hidden' && !moderating) {
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    }
    if (!moderating && !this.canView(event, viewer)) {
      throw this.membersOnly(event, viewer);
    }
    return { event, viewer, isAdmin };
  }

  /**
   * What the server knows about a signed-in viewer of the event. The group's
   * status doesn't count, on purpose (review #264): a deactivated group's
   * members still see its members-only events, past ones are their history
   * (Figma A-08), and its admins still manage them, which changes nothing
   * once the upcoming ones are cancelled.
   */
  private async viewerOf(
    event: EventDetail,
    viewerId: string,
  ): Promise<NonNullable<EventViewer>> {
    const isOrganizer = event.organizer.id === viewerId;
    const [participation, standing] = await Promise.all([
      this.eventRepository.findParticipationStatus(event.id, viewerId),
      // pending members have no role here
      event.group && !isOrganizer
        ? this.eventRepository.findGroupStanding(event.group.id, viewerId)
        : null,
    ]);
    return {
      isOrganizer,
      participation,
      // admins are active members too
      isGroupMember: standing === 'admin' || standing === 'member',
      isGroupAdmin: standing === 'admin',
      isBlockedInGroup: standing === 'blocked',
    };
  }

  private membersOnly(event: EventDetail, viewer: EventViewer): HttpException {
    // a members-only event always has a group; without one it is nobody's.
    // Blocked in the group (#63): as if the event didn't exist, nothing to ask for
    if (!event.group || viewer?.isBlockedInGroup) {
      return new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    }
    if (!viewer) {
      return new UnauthorizedException({
        code: 'UNAUTHENTICATED',
        message: 'Akce je jen pro členy skupiny. Přihlas se.',
      });
    }
    return new ForbiddenException({
      code: 'MEMBERS_ONLY',
      message: 'Akce je jen pro členy skupiny.',
      groupId: event.group.id,
    });
  }

  /**
   * „Příště“ (#548, PO-15) for each attended event that has one, by its id:
   * one query for all of them (`findNextEventCandidates`), none without any.
   */
  private async findNextEvents(
    events: PublicEvent[],
    viewerId: string,
    now: Date,
  ): Promise<Map<string, NextEvent>> {
    const result = new Map<string, NextEvent>();
    if (events.length === 0) return result;
    const sources: NextEventSource[] = events.map((event) => ({
      id: event.id,
      activityId: event.activity.id,
      organizerId: event.organizer.id,
      groupId: event.group?.id ?? null,
    }));
    const candidates = await this.eventRepository.findNextEventCandidates({
      sources,
      viewerId,
      now,
      limit: NEXT_EVENT_SCAN_LIMIT,
    });
    for (const source of sources) {
      const next = pickNextEvent(source, candidates);
      if (next) result.set(source.id, next);
    }
    return result;
  }

  private canView(event: EventDetail, viewer: EventViewer): boolean {
    // a group that blocked the viewer shows them none of its events (#63)
    if (viewer?.isBlockedInGroup) return false;
    // a private event is reachable by anyone with the link
    if (event.visibility !== 'members') return true;
    return viewer !== null && (viewer.isOrganizer || viewer.isGroupMember);
  }
}
