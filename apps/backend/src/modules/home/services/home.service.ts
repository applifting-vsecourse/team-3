import {
  PublicEvent,
  PublicEventFilters,
  PublicEventSort,
} from '@/modules/event/domain/event';
import type { EventCursor } from '@/modules/event/domain/event-cursor';
import { isPromotingList } from '@/modules/event/domain/promoted';
import { EventRepository } from '@/modules/event/repositories/event.repository';
import {
  EventsService,
  SCAN_LIMIT,
} from '@/modules/event/services/events.service';
import { GroupSummary } from '@/modules/group/domain/group';
import { GroupRepository } from '@/modules/group/repositories/group.repository';
import {
  HomeLocalitySource,
  resolveHomeLocalityId,
} from '@/modules/home/domain/home-locality';
import {
  buildHomeEventSections,
  HomeEventSectionKey,
  HomeViewer,
  orderRecruitingGroups,
  ratingKeyOf,
} from '@/modules/home/domain/home-sections';
import { keepPicked, PickFilters } from '@/modules/home/domain/picked-events';
import { HomeRepository } from '@/modules/home/repositories/home.repository';
import { RatingSummary } from '@/modules/rating/domain/rating-summary';
import { Config } from '@/shared/config/config.service';
import { LatLng } from '@/shared/geo/distance';
import { BadRequestException, Injectable } from '@nestjs/common';

/**
 * How many groups with an upcoming event are loaded before ordering them by
 * their next event. The endpoint is public, so the query stays bounded.
 */
export const GROUP_SCAN_LIMIT = 500;

/**
 * How many of the nearest events the landing page picks its sections from
 * when its locality has nothing to join (#299): enough for the panel and
 * every section (1 + 6 × 3), with some to spare for the rules that skip full
 * events or the viewer's own.
 */
export const NEAREST_POOL = 30;

/**
 * „Nearest“ is looked for within this many km first: the widest radius the API takes, wider
 * than the okolí /akce offers (50 km). Cards past 50 km lead to /akce?okoli=vse, all of Czechia
 * nearest first (#327).
 */
export const NEAR_KM = 100;

export type HomeSection =
  | { key: HomeEventSectionKey; events: PublicEvent[]; isRandom?: boolean }
  | { key: 'groups'; groups: GroupSummary[] };

export type HomeView = {
  /**
   * The page's locality; null = all of Czechia. For a district the sections
   * cover its whole city, „Kousek od tebe“ is measured from the district.
   */
  locality: {
    id: string;
    slug: string;
    name: string;
    source: HomeLocalitySource;
  } | null;
  /** In the order of the page, only those with something in them. */
  sections: HomeSection[];
  /**
   * Nothing in the locality one can join (#299) — no events at all, or only
   * full ones and, for a signed-in user, their own or those they already
   * joined: the event sections are the nearest events anywhere instead, each
   * with its distance from the locality's centre — none when nothing near can
   * be joined either (review #321). Groups stay the locality's.
   */
  isWidened: boolean;
  /**
   * The page's area has upcoming public events at all, full ones and the
   * viewer's own included (#299). With `isWidened` it tells „nothing here“
   * from „nothing here one can join“, so the page never says a place is empty
   * when it is not.
   */
  hasLocalityEvents: boolean;
};

@Injectable()
export class HomeService {
  constructor(
    private readonly homeRepository: HomeRepository,
    private readonly eventRepository: EventRepository,
    private readonly groupRepository: GroupRepository,
    private readonly eventsService: EventsService,
    private readonly config: Config,
  ) {}

  /**
   * A quick pick on /akce (#250): the ordinary list filters and order, then
   * the personal parts with the landing page's rules (`keepPicked`), then the
   * limit — so matching events never fall behind it. `viewerId` is always
   * the session's user.
   */
  async getPickedEvents(
    filters: PublicEventFilters,
    options: {
      sort?: PublicEventSort;
      limit?: number;
      after?: EventCursor;
    },
    picks: PickFilters,
    viewerId: string | null,
    now: Date = new Date(),
  ): Promise<{ events: PublicEvent[]; nextCursor: string | null }> {
    const isPersonal = Boolean(picks.interests || picks.notJoined);
    const viewerData =
      viewerId && isPersonal
        ? await this.homeRepository.findViewer(viewerId, now)
        : null;
    const viewer: HomeViewer | null = viewerId
      ? {
          id: viewerId,
          interestActivityIds: viewerData?.interestActivityIds ?? [],
          joinedEventIds: viewerData?.joinedEventIds ?? [],
        }
      : null;
    let ratings = new Map<string, RatingSummary>();
    const { events: picked, nextCursor } =
      await this.eventsService.getPublicEventsPage(
        // a group that blocked the viewer shows them none of its events (#63)
        { ...filters, viewerId: viewerId ?? undefined },
        {
          ...options,
          keep: async (events) => {
            if (picks.wellRated) {
              ratings = await this.homeRepository.findRatingSummaries(
                ratingOwnersOf(events),
              );
            }
            return keepPicked(events, picks, viewer, ratings);
          },
        },
        now,
      );
    // the card says why the event is in the pick (PO-04, #532): the summaries
    // loaded for the rule, no query more
    const explained = picks.wellRated
      ? picked.map((event) => ({
          ...event,
          organizerRating: ratings.get(ratingKeyOf(event)),
        }))
      : picked;
    // the viewer's own role on each card, as GET /events has it (QA-06)
    return {
      events: await this.eventsService.withViewerRoles(explained, viewerId),
      nextCursor,
    };
  }

  /**
   * The sections of the landing page (#182, B-027). `viewerId` is always the
   * session's user, never something from the request.
   */
  async getHome(
    query: { localityId?: string; wholeCountry?: boolean },
    viewerId: string | null,
    now: Date = new Date(),
    random: () => number = Math.random,
  ): Promise<HomeView> {
    const viewerData = viewerId
      ? await this.homeRepository.findViewer(viewerId, now)
      : null;
    const viewer: HomeViewer | null = viewerId
      ? {
          id: viewerId,
          interestActivityIds: viewerData?.interestActivityIds ?? [],
          joinedEventIds: viewerData?.joinedEventIds ?? [],
        }
      : null;

    const resolved = resolveHomeLocalityId({
      queryLocalityId: query.localityId,
      isWholeCountry: query.wholeCountry,
      profileLocalityId: viewerData?.homeLocalityId,
    });
    const locality = resolved
      ? await this.homeRepository.findLocality(resolved.id)
      : null;
    if (resolved && !locality) {
      // shown as it is, so in Czech (like creating an event)
      throw new BadRequestException({
        code: 'UNKNOWN_LOCALITY',
        message: 'Neznámá lokalita.',
      });
    }

    // „v okolí Prahy 3“ (Figma A-01pd): a district alone is too small for the
    // page (a few events, often no group), so the sections cover its whole
    // city; „Kousek od tebe“ still measures from the district itself.
    const areaId = locality ? (locality.parentId ?? locality.id) : undefined;
    // a group that blocked the viewer shows them none of its events (#63)
    const filters = { localityId: areaId, viewerId: viewerId ?? undefined };
    const [events, interest, groups] = await Promise.all([
      this.eventRepository.findPublicEvents({
        filters,
        now,
        limit: SCAN_LIMIT,
      }),
      // „O tyhle akce je zájem“ is for visitors only
      viewer
        ? new Map<string, number>()
        : this.eventRepository.countInterest(filters, now),
      this.groupRepository.findRecruitingGroups({
        localityId: areaId,
        viewerId,
        now,
        limit: GROUP_SCAN_LIMIT,
      }),
    ]);
    // promoted to the viewer (#104): only on the page of their own home locality, which the
    // okolí is measured from, and only with the paid plan on
    const recommended =
      this.config.premiumEnabled &&
      viewer &&
      viewerData &&
      locality &&
      locality.id === viewerData.homeLocalityId
        ? await this.homeRepository.findRecommendedEvents(
            {
              id: viewer.id,
              interestActivityIds: viewerData.profileInterestActivityIds,
              home: { lat: locality.lat, lng: locality.lng },
            },
            now,
          )
        : [];
    const ratings = await this.homeRepository.findRatingSummaries(
      ratingOwnersOf([...events, ...recommended]),
    );

    const sectionsInput = {
      events,
      interest,
      ratings,
      center: locality,
      viewer,
      now,
      random,
      // all of Czechia without a locality keeps its order, as /api/events does (review #567)
      isPromoting: isPromotingList(filters),
    };
    let sections: HomeSection[] = buildHomeEventSections({
      ...sectionsInput,
      recommended,
    });
    // a paid recommendation adds to the page, it never stands in for its own events (QA-A220):
    // whether the locality is empty is told without it
    const isLocalityEmpty =
      recommended.length === 0
        ? sections.length === 0
        : buildHomeEventSections(sectionsInput).length === 0;
    // #299: a locality with nothing to join is no empty page — the nearest
    // events anywhere, by their distance from it. Nothing to join is not
    // nothing at all: full events and the viewer's own leave no section either.
    let isWidened = false;
    if (locality && isLocalityEmpty) {
      const [nearest, interestEverywhere] = await Promise.all([
        this.nearestEvents(
          { lat: locality.lat, lng: locality.lng },
          viewerId,
          now,
        ),
        viewer
          ? new Map<string, number>()
          : this.eventRepository.countInterest({}, now),
      ]);
      sections = buildHomeEventSections({
        events: nearest,
        interest: interestEverywhere,
        ratings: await this.homeRepository.findRatingSummaries(
          ratingOwnersOf([...nearest, ...recommended]),
        ),
        center: locality,
        viewer,
        now,
        random,
        // still shown, „Propagováno“, next to the nearest events (QA-A220)
        recommended,
      });
      // also when nothing near can be joined: the page says so instead of a
      // neutral line over nothing (review #321)
      isWidened = true;
    }
    const recruiting = orderRecruitingGroups(groups);
    if (recruiting.length > 0) {
      sections.push({ key: 'groups', groups: recruiting });
    }

    return {
      locality:
        locality && resolved
          ? {
              id: locality.id,
              slug: locality.slug,
              name: locality.name,
              source: resolved.source,
            }
          : null,
      sections,
      isWidened,
      hasLocalityEvents: events.length > 0,
    };
  }

  /**
   * The NEAREST_POOL events nearest to the point, each with its distance, by
   * the same search as /akce (`sort: 'distance'`, review #321). Within
   * NEAR_KM first: with a circle the database looks only around the point, so
   * a near event weeks away is not lost behind the SCAN_LIMIT soonest events
   * of the whole country. Only when fewer are that near, the whole country by
   * distance tops them up — there the list's known limit applies (B-023).
   */
  private async nearestEvents(
    point: LatLng,
    viewerId: string | null,
    now: Date,
  ): Promise<PublicEvent[]> {
    const options = { sort: 'distance' as const, limit: NEAREST_POOL };
    const blocked = { viewerId: viewerId ?? undefined };
    const near = await this.eventsService.getPublicEvents(
      { point, radiusKm: NEAR_KM, ...blocked },
      options,
      now,
    );
    if (near.length >= NEAREST_POOL) return near;
    const anywhere = await this.eventsService.getPublicEvents(
      { point, ...blocked },
      options,
      now,
    );
    const nearIds = new Set(near.map((event) => event.id));
    return [
      ...near,
      ...anywhere.filter((event) => !nearIds.has(event.id)),
    ].slice(0, NEAREST_POOL);
  }
}

/** Organizers of personal events and groups of group events, each once. */
const ratingOwnersOf = (
  events: PublicEvent[],
): { userIds: string[]; groupIds: string[] } => ({
  userIds: [
    ...new Set(
      events.filter((event) => !event.group).map((event) => event.organizer.id),
    ),
  ],
  groupIds: [
    ...new Set(
      events.flatMap((event) => (event.group ? [event.group.id] : [])),
    ),
  ],
});
