import { computeCapacity } from '@/modules/event/domain/capacity';
import { PublicEvent } from '@/modules/event/domain/event';
import { EventRepository } from '@/modules/event/repositories/event.repository';
import {
  EventsService,
  SCAN_LIMIT,
} from '@/modules/event/services/events.service';
import { GroupRepository } from '@/modules/group/repositories/group.repository';
import { HomeRepository } from '@/modules/home/repositories/home.repository';
import { Config } from '@/shared/config/config.service';
import { BadRequestException } from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import {
  GROUP_SCAN_LIMIT,
  HomeService,
  NEAR_KM,
  NEAREST_POOL,
} from './home.service';

const now = new Date('2026-11-04T10:00:00.000Z');
const PRAHA_3 = {
  id: 'l-praha-3',
  slug: 'praha-3',
  name: 'Praha 3',
  lat: 50.0833,
  lng: 14.45,
  parentId: 'l-praha',
};
const PRAHA = {
  id: 'l-praha',
  slug: 'praha',
  name: 'Praha',
  lat: 50.0755,
  lng: 14.4378,
  parentId: null,
};

const anEvent = (
  id: string,
  approved: number,
  extra: Partial<PublicEvent> = {},
): PublicEvent => ({
  id,
  title: `Akce ${id}`,
  summary: null,
  startsAt: new Date('2026-11-05T16:00:00.000Z'),
  endsAt: null,
  address: 'Praha',
  lat: PRAHA_3.lat,
  lng: PRAHA_3.lng,
  activity: {
    id: 'a-volejbal',
    slug: 'volejbal',
    name: 'Volejbal',
    keywords: [],
    category: { id: 'c-sport', slug: 'sport', name: 'Sport', icon: 'ball' },
  },
  locality: { id: PRAHA_3.id, slug: PRAHA_3.slug, name: PRAHA_3.name },
  organizer: { id: 'u-org', name: 'Petra', nickname: 'Petra' },
  group: null,
  minParticipants: 4,
  maxParticipants: 10,
  approvalMode: 'open',
  capacity: computeCapacity(
    { minParticipants: 4, maxParticipants: 10, offAppCount: 0 },
    approved,
  ),
  isPromoted: false,
  imageKey: null,
  distanceKm: null,
  ...extra,
});

describe('HomeService', () => {
  let homeRepository: MockProxy<HomeRepository>;
  let eventRepository: MockProxy<EventRepository>;
  let groupRepository: MockProxy<GroupRepository>;
  let eventsService: MockProxy<EventsService>;
  let service: HomeService;
  let config: { premiumEnabled: boolean };

  beforeEach(() => {
    homeRepository = mock<HomeRepository>();
    eventRepository = mock<EventRepository>();
    groupRepository = mock<GroupRepository>();
    eventRepository.findPublicEvents.mockResolvedValue([]);
    eventRepository.countInterest.mockResolvedValue(new Map());
    groupRepository.findRecruitingGroups.mockResolvedValue([]);
    homeRepository.findRatingSummaries.mockResolvedValue(new Map());
    eventsService = mock<EventsService>();
    eventsService.getPublicEvents.mockResolvedValue([]);
    // the viewer's role is EventsService's (QA-06); here it passes the events through
    eventsService.withViewerRoles.mockImplementation(async (events) => events);
    config = { premiumEnabled: false };
    service = new HomeService(
      homeRepository,
      eventRepository,
      groupRepository,
      eventsService,
      config as Config,
    );
  });

  it('a visitor without a locality: all of Czechia, nothing personal asked for', async () => {
    const home = await service.getHome({}, null, now);

    expect(home).toEqual({
      locality: null,
      sections: [],
      isWidened: false,
      hasLocalityEvents: false,
    });
    expect(homeRepository.findViewer).not.toHaveBeenCalled();
    expect(eventRepository.findPublicEvents).toHaveBeenCalledWith({
      filters: { localityId: undefined },
      now,
      limit: SCAN_LIMIT,
    });
    expect(groupRepository.findRecruitingGroups).toHaveBeenCalledWith({
      localityId: undefined,
      viewerId: null,
      now,
      limit: GROUP_SCAN_LIMIT,
    });
  });

  describe('a locality with no events (#299)', () => {
    const POLICE = {
      id: 'l-police',
      slug: 'police-nad-metuji',
      name: 'Police nad Metují',
      lat: 50.5369,
      lng: 16.2335,
      parentId: null,
    };
    // Trutnov misses one person, Praha three; distances as EventsService
    // gives them (sort: 'distance')
    const trutnov = anEvent('trutnov', 3, {
      lat: 50.561,
      lng: 15.9127,
      distanceKm: 22.8,
    });
    const praha = anEvent('praha', 1, { distanceKm: 136.3 });
    const point = { lat: POLICE.lat, lng: POLICE.lng };

    beforeEach(() => {
      homeRepository.findLocality.mockResolvedValue(POLICE);
      eventRepository.findPublicEvents.mockResolvedValue([]);
      // within 100 km only Trutnov, the whole country both
      eventsService.getPublicEvents.mockImplementation((filters) =>
        Promise.resolve(filters.radiusKm ? [trutnov] : [trutnov, praha]),
      );
    });

    it('the sections come from the nearest events, by the search of /akce, with their distance', async () => {
      const home = await service.getHome({ localityId: POLICE.id }, null, now);

      expect(home.isWidened).toBe(true);
      // nothing there at all: the page may say so
      expect(home.hasLocalityEvents).toBe(false);
      expect(home.locality?.slug).toBe('police-nad-metuji');
      // review #321: the same search as /akce, near first, then the country
      expect(eventsService.getPublicEvents).toHaveBeenNthCalledWith(
        1,
        { point, radiusKm: NEAR_KM },
        { sort: 'distance', limit: NEAREST_POOL },
        now,
      );
      expect(eventsService.getPublicEvents).toHaveBeenNthCalledWith(
        2,
        { point },
        { sort: 'distance', limit: NEAREST_POOL },
        now,
      );
      expect(eventRepository.countInterest).toHaveBeenLastCalledWith({}, now);
      const events = home.sections.flatMap((section) =>
        'events' in section ? section.events : [],
      );
      expect(home.sections.map((section) => section.key)).toEqual([
        'highlight',
        'missing',
      ]);
      expect(events.map((event) => [event.id, event.distanceKm])).toEqual([
        ['trutnov', 22.8],
        ['praha', 136.3],
      ]);
    });

    it('enough events near: the whole country is not asked', async () => {
      const near = Array.from({ length: NEAREST_POOL }, (_, i) =>
        anEvent(`n${i}`, 3, { distanceKm: i }),
      );
      eventsService.getPublicEvents.mockResolvedValue(near);

      await service.getHome({ localityId: POLICE.id }, null, now);

      expect(eventsService.getPublicEvents).toHaveBeenCalledTimes(1);
    });

    it('only full events in the locality: widened, but the locality is not empty', async () => {
      const full = anEvent('full', 10, { distanceKm: 0.4 });
      eventRepository.findPublicEvents.mockResolvedValue([full]);
      eventsService.getPublicEvents.mockResolvedValue([full, trutnov]);

      const home = await service.getHome({ localityId: POLICE.id }, null, now);

      expect(home).toMatchObject({ isWidened: true, hasLocalityEvents: true });
      const ids = home.sections.flatMap((section) =>
        'events' in section ? section.events.map((event) => event.id) : [],
      );
      expect(ids).toEqual(['trutnov']);
    });

    it("only the signed-in organizer's own event: widened, the locality is not empty", async () => {
      const own = anEvent('own', 1, {
        organizer: { id: 'u-me', name: 'Já', nickname: 'Já' },
        distanceKm: 0.2,
      });
      homeRepository.findViewer.mockResolvedValue({
        homeLocalityId: null,
        interestActivityIds: [],
        profileInterestActivityIds: [],
        joinedEventIds: [],
      });
      eventRepository.findPublicEvents.mockResolvedValue([own]);
      eventsService.getPublicEvents.mockResolvedValue([own, trutnov]);

      const home = await service.getHome(
        { localityId: POLICE.id },
        'u-me',
        now,
      );

      expect(home).toMatchObject({ isWidened: true, hasLocalityEvents: true });
      const ids = home.sections.flatMap((section) =>
        'events' in section ? section.events.map((event) => event.id) : [],
      );
      expect(ids).not.toContain('own');
      expect(ids).toContain('trutnov');
    });

    it('nothing near to join either: still widened, with no sections, so the page can say so (review #321)', async () => {
      // the only near event is full
      eventsService.getPublicEvents.mockResolvedValue([
        anEvent('full', 10, { distanceKm: 3 }),
      ]);

      const home = await service.getHome({ localityId: POLICE.id }, null, now);

      expect(home).toMatchObject({
        isWidened: true,
        hasLocalityEvents: false,
        sections: [],
      });
    });

    it('nothing anywhere: widened, no sections', async () => {
      eventsService.getPublicEvents.mockResolvedValue([]);

      const home = await service.getHome({ localityId: POLICE.id }, null, now);

      expect(home).toMatchObject({ isWidened: true, sections: [] });
    });

    it('a locality with events of its own is never widened', async () => {
      eventRepository.findPublicEvents.mockResolvedValue([trutnov]);

      const home = await service.getHome({ localityId: POLICE.id }, null, now);

      expect(home.isWidened).toBe(false);
      expect(eventsService.getPublicEvents).not.toHaveBeenCalled();
    });

    it('all of Czechia has nothing to widen to', async () => {
      const home = await service.getHome({}, null, now);

      expect(home.isWidened).toBe(false);
      expect(eventsService.getPublicEvents).not.toHaveBeenCalled();
    });
  });

  it('a visitor with the locality of the page gets it back, with popular events', async () => {
    homeRepository.findLocality.mockResolvedValue(PRAHA_3);
    eventRepository.findPublicEvents.mockResolvedValue([anEvent('e1', 4)]);
    eventRepository.countInterest.mockResolvedValue(new Map([['e1', 3]]));

    const home = await service.getHome({ localityId: PRAHA_3.id }, null, now);

    expect(home.locality).toEqual({
      id: PRAHA_3.id,
      slug: PRAHA_3.slug,
      name: PRAHA_3.name,
      source: 'query',
    });
    // a district: the sections cover its whole city
    expect(eventRepository.countInterest).toHaveBeenCalledWith(
      { localityId: PRAHA.id },
      now,
    );
    // in the same spot, so „Kousek od tebe“ comes first and takes it
    expect(home.sections.map((section) => section.key)).toEqual(['nearby']);
  });

  it('signed in without a locality asked for: the home locality from the profile', async () => {
    homeRepository.findViewer.mockResolvedValue({
      homeLocalityId: PRAHA_3.id,
      interestActivityIds: ['a-volejbal'],
      profileInterestActivityIds: ['a-volejbal'],
      joinedEventIds: ['joined'],
    });
    homeRepository.findLocality.mockResolvedValue(PRAHA_3);
    eventRepository.findPublicEvents.mockResolvedValue([
      anEvent('joined', 3),
      anEvent('e1', 4),
    ]);

    const home = await service.getHome({}, 'u-me', now);

    expect(homeRepository.findViewer).toHaveBeenCalledWith('u-me', now);
    expect(homeRepository.findLocality).toHaveBeenCalledWith(PRAHA_3.id);
    expect(home.locality?.source).toBe('profile');
    // no popular for a signed-in user, so interest isn't even counted
    expect(eventRepository.countInterest).not.toHaveBeenCalled();
    expect(home.sections).toEqual([
      { key: 'interests', events: [anEvent('e1', 4)] },
    ]);
    expect(groupRepository.findRecruitingGroups).toHaveBeenCalledWith(
      expect.objectContaining({ viewerId: 'u-me', localityId: PRAHA.id }),
    );
  });

  it('a district covers its whole city, „Kousek od tebe“ measures from the district', async () => {
    homeRepository.findLocality.mockResolvedValue(PRAHA_3);
    eventRepository.findPublicEvents.mockResolvedValue([
      // at the center of Prague, ~1 km from the center of Praha 3
      anEvent('center', 4, { lat: PRAHA.lat, lng: PRAHA.lng }),
      anEvent('in-praha-3', 4),
    ]);

    const home = await service.getHome({ localityId: PRAHA_3.id }, null, now);

    expect(eventRepository.findPublicEvents).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { localityId: PRAHA.id } }),
    );
    expect(groupRepository.findRecruitingGroups).toHaveBeenCalledWith(
      expect.objectContaining({ localityId: PRAHA.id }),
    );
    // the page still says Praha 3
    expect(home.locality?.id).toBe(PRAHA_3.id);
    expect(home.sections).toEqual([
      {
        key: 'nearby',
        events: [
          expect.objectContaining({ id: 'in-praha-3' }),
          expect.objectContaining({ id: 'center' }),
        ],
      },
    ]);
  });

  it('a city stays the city', async () => {
    homeRepository.findLocality.mockResolvedValue(PRAHA);

    await service.getHome({ localityId: PRAHA.id }, null, now);

    expect(eventRepository.findPublicEvents).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { localityId: PRAHA.id } }),
    );
  });

  describe('topped events (#69, review #567)', () => {
    const events = (): PublicEvent[] => [
      anEvent('one-missing', 3),
      anEvent('topped', 1, { isPromoted: true }),
    ];
    const eventIds = (home: { sections: unknown[] }): string[] =>
      (home.sections as { events?: PublicEvent[] }[]).flatMap(
        (section) => section.events?.map((event) => event.id) ?? [],
      );

    it('first on the page of a locality', async () => {
      homeRepository.findLocality.mockResolvedValue(PRAHA);
      eventRepository.findPublicEvents.mockResolvedValue(events());

      const home = await service.getHome({ localityId: PRAHA.id }, null, now);

      expect(eventIds(home)[0]).toBe('topped');
    });

    it('all of Czechia without a locality keeps its own order, as /api/events', async () => {
      eventRepository.findPublicEvents.mockResolvedValue(events());

      const home = await service.getHome({}, null, now);

      expect(eventIds(home)).toEqual(['one-missing', 'topped']);
    });
  });

  it('all of Czechia picked on purpose: no home locality in its place (#299)', async () => {
    homeRepository.findViewer.mockResolvedValue({
      homeLocalityId: PRAHA_3.id,
      interestActivityIds: [],
      profileInterestActivityIds: [],
      joinedEventIds: [],
    });

    const home = await service.getHome({ wholeCountry: true }, 'u-jakub', now);

    expect(home.locality).toBeNull();
    expect(homeRepository.findLocality).not.toHaveBeenCalled();
    expect(eventRepository.findPublicEvents).toHaveBeenCalledWith({
      // a group that blocked the viewer shows them none of its events (#63)
      filters: { localityId: undefined, viewerId: 'u-jakub' },
      now,
      limit: SCAN_LIMIT,
    });
  });

  it('the locality asked for wins over the profile', async () => {
    homeRepository.findViewer.mockResolvedValue({
      homeLocalityId: 'l-brno',
      interestActivityIds: [],
      profileInterestActivityIds: [],
      joinedEventIds: [],
    });
    homeRepository.findLocality.mockResolvedValue(PRAHA_3);

    const home = await service.getHome({ localityId: PRAHA_3.id }, 'u-me', now);

    expect(homeRepository.findLocality).toHaveBeenCalledWith(PRAHA_3.id);
    expect(home.locality?.source).toBe('query');
  });

  it('an unknown locality is a 400', async () => {
    homeRepository.findLocality.mockResolvedValue(null);

    await expect(
      service.getHome({ localityId: 'nope' }, null, now),
    ).rejects.toThrow(BadRequestException);
    expect(eventRepository.findPublicEvents).not.toHaveBeenCalled();
  });

  it('asks for the ratings of personal organizers and of groups, each once', async () => {
    eventRepository.findPublicEvents.mockResolvedValue([
      anEvent('e1', 4, { organizer: { id: 'u1', name: 'A', nickname: 'A' } }),
      anEvent('e2', 4, { organizer: { id: 'u1', name: 'A', nickname: 'A' } }),
      anEvent('e3', 4, {
        organizer: { id: 'u2', name: 'B', nickname: 'B' },
        group: { id: 'g1', name: 'Parta' },
      }),
    ]);
    homeRepository.findRatingSummaries.mockResolvedValue(
      new Map([['group:g1', { average: 4.8, count: 5 }]]),
    );

    const home = await service.getHome({}, null, now);

    expect(homeRepository.findRatingSummaries).toHaveBeenCalledWith({
      userIds: ['u1'],
      groupIds: ['g1'],
    });
    expect(home.sections).toEqual([
      {
        key: 'wellRated',
        // the card says why, from the same summaries (PO-04, #532)
        events: [
          expect.objectContaining({
            id: 'e3',
            organizerRating: { average: 4.8, count: 5 },
          }),
        ],
      },
    ]);
    expect(homeRepository.findRatingSummaries).toHaveBeenCalledTimes(1);
  });

  it('groups come last, ordered, without the time of their next event', async () => {
    groupRepository.findRecruitingGroups.mockResolvedValue([
      {
        id: 'g1',
        name: 'Parta',
        type: 'public',
        activity: anEvent('x', 0).activity,
        locality: anEvent('x', 0).locality,
        memberCount: 3,
        imageKey: null,
        recruitingPaused: false,
        nextEventAt: new Date('2026-11-05T10:00:00.000Z'),
      },
    ]);
    eventRepository.findPublicEvents.mockResolvedValue([anEvent('e1', 3)]);

    const home = await service.getHome({}, null, now);

    expect(home.sections.map((section) => section.key)).toEqual([
      'highlight',
      'groups',
    ]);
    expect(home.sections[1]).toEqual({
      key: 'groups',
      groups: [expect.not.objectContaining({ nextEventAt: expect.anything() })],
    });
  });

  describe('getPickedEvents (#250)', () => {
    // the events service's page: what `keep` leaves, cut to the limit
    const listed = (list: PublicEvent[]) =>
      eventsService.getPublicEventsPage.mockImplementation(
        async (_, { keep, limit } = {}) => ({
          events: (await keep!(list)).slice(0, limit),
          nextCursor: null,
        }),
      );

    it('asks the event list for the filters, then keeps what the pick wants, then cuts', async () => {
      listed([
        anEvent('mine', 1, {
          organizer: { id: 'u-me', name: 'Já', nickname: 'Já' },
        }),
        anEvent('joined', 1),
        anEvent('tenis', 1, {
          activity: { ...anEvent('x', 1).activity, id: 'a-tenis' },
        }),
        anEvent('volejbal', 1),
      ]);
      homeRepository.findViewer.mockResolvedValue({
        homeLocalityId: null,
        interestActivityIds: ['a-volejbal'],
        profileInterestActivityIds: ['a-volejbal'],
        joinedEventIds: ['joined'],
      });

      const { events } = await service.getPickedEvents(
        { capacity: 'missing' },
        { sort: 'distance', limit: 5 },
        { interests: true, notJoined: true },
        'u-me',
        now,
      );

      expect(events.map((event) => event.id)).toEqual(['volejbal']);
      expect(eventsService.getPublicEventsPage).toHaveBeenCalledWith(
        { capacity: 'missing', viewerId: 'u-me' },
        expect.objectContaining({ sort: 'distance', limit: 5 }),
        now,
      );
      expect(homeRepository.findRatingSummaries).not.toHaveBeenCalled();
      // the role only for what is left after the pick and the cut (QA-06)
      expect(eventsService.withViewerRoles).toHaveBeenCalledWith(
        [expect.objectContaining({ id: 'volejbal' })],
        'u-me',
      );
    });

    it('keeps only the well rated, by the summaries of their organizers and groups', async () => {
      listed([
        anEvent('great', 1, {
          organizer: { id: 'u-great', name: 'A', nickname: 'A' },
        }),
        anEvent('new', 1, {
          organizer: { id: 'u-new', name: 'B', nickname: 'B' },
        }),
      ]);
      homeRepository.findRatingSummaries.mockResolvedValue(
        new Map([
          ['user:u-great', { average: 4.8, count: 5 }],
          ['user:u-new', { average: 5, count: 1 }],
        ]),
      );

      const { events } = await service.getPickedEvents(
        {},
        {},
        { wellRated: true },
        null,
        now,
      );

      expect(events.map((event) => event.id)).toEqual(['great']);
      expect(homeRepository.findViewer).not.toHaveBeenCalled();
    });

    // PO-04 (#532): the card says why the event is in the pick
    it("gives the well rated the rating that put them there, the group's for a group event, from one query", async () => {
      listed([
        anEvent('own', 1, {
          organizer: { id: 'u-great', name: 'A', nickname: 'A' },
        }),
        anEvent('of-group', 1, {
          organizer: { id: 'u-new', name: 'B', nickname: 'B' },
          group: { id: 'g-1', name: 'Běžci' },
        }),
      ]);
      homeRepository.findRatingSummaries.mockResolvedValue(
        new Map([
          ['user:u-great', { average: 4.6, count: 12 }],
          ['group:g-1', { average: 4.9, count: 40 }],
        ]),
      );

      const { events } = await service.getPickedEvents(
        {},
        {},
        { wellRated: true },
        null,
        now,
      );

      expect(
        events.map(({ id, organizerRating }) => ({ id, organizerRating })),
      ).toEqual([
        { id: 'own', organizerRating: { average: 4.6, count: 12 } },
        { id: 'of-group', organizerRating: { average: 4.9, count: 40 } },
      ]);
      expect(homeRepository.findRatingSummaries).toHaveBeenCalledTimes(1);
      expect(homeRepository.findRatingSummaries).toHaveBeenCalledWith({
        userIds: ['u-great'],
        groupIds: ['g-1'],
      });
    });

    it('gives no rating to the other picks', async () => {
      listed([anEvent('e1', 1)]);

      const { events } = await service.getPickedEvents(
        {},
        {},
        { interests: true },
        null,
        now,
      );

      expect(events[0].organizerRating).toBeUndefined();
    });
  });

  describe('promoted to the viewer (#104)', () => {
    const recommended = { ...anEvent('promoted', 4), isRecommended: true };
    const signedInAtHome = (): void => {
      homeRepository.findViewer.mockResolvedValue({
        homeLocalityId: PRAHA_3.id,
        profileInterestActivityIds: ['a-volejbal'],
        interestActivityIds: ['a-volejbal', 'a-past'],
        joinedEventIds: [],
      });
      homeRepository.findLocality.mockResolvedValue(PRAHA_3);
      homeRepository.findRecommendedEvents.mockResolvedValue([recommended]);
    };

    it('on the page of the home locality: the profile’s interests around its centre, first', async () => {
      config.premiumEnabled = true;
      signedInAtHome();
      eventRepository.findPublicEvents.mockResolvedValue([anEvent('e1', 4)]);

      const home = await service.getHome({}, 'u-me', now);

      expect(homeRepository.findRecommendedEvents).toHaveBeenCalledWith(
        {
          id: 'u-me',
          interestActivityIds: ['a-volejbal'],
          home: { lat: PRAHA_3.lat, lng: PRAHA_3.lng },
        },
        now,
      );
      expect(home.sections[0]).toEqual({
        key: 'interests',
        events: [recommended, anEvent('e1', 4)],
      });
    });

    it('an empty home locality still widens to the nearest events; the promoted one stays too (QA-A220)', async () => {
      config.premiumEnabled = true;
      signedInAtHome();
      eventRepository.findPublicEvents.mockResolvedValue([]);
      eventsService.getPublicEvents.mockResolvedValue([anEvent('near', 3)]);

      const home = await service.getHome({}, 'u-me', now);

      expect(home.isWidened).toBe(true);
      const ids = home.sections.flatMap((section) =>
        'events' in section ? section.events.map((event) => event.id) : [],
      );
      expect(ids).toEqual(expect.arrayContaining(['near', 'promoted']));
    });

    it('with PREMIUM_ENABLED off: nothing looked for, nothing recommended', async () => {
      signedInAtHome();

      const home = await service.getHome({}, 'u-me', now);

      expect(homeRepository.findRecommendedEvents).not.toHaveBeenCalled();
      expect(home.sections).toEqual([]);
    });

    it('on another locality’s page: none, the okolí is the home’s', async () => {
      config.premiumEnabled = true;
      signedInAtHome();
      homeRepository.findLocality.mockResolvedValue(PRAHA);

      await service.getHome({ localityId: PRAHA.id }, 'u-me', now);

      expect(homeRepository.findRecommendedEvents).not.toHaveBeenCalled();
    });
  });
});
