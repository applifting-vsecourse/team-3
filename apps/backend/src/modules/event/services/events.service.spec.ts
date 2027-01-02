import { EmailService } from '@/core/email/interfaces/email-service.interface';
import { BackgroundWork } from '@/core/shutdown/background-work';
import { computeCapacity } from '@/modules/event/domain/capacity';
import {
  EventDetail,
  MyEvent,
  NewEvent,
  PublicEvent,
} from '@/modules/event/domain/event';
import { decodeCursor, EventCursor } from '@/modules/event/domain/event-cursor';
import { JoinState } from '@/modules/event/domain/participation';
import { SIMILAR_NEAR_KM } from '@/modules/event/domain/similar-events';
import { EventRepository } from '@/modules/event/repositories/event.repository';
import { NotificationRepository } from '@/modules/notification/repositories/notification.repository';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { Config } from '@/shared/config/config.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import sharp from 'sharp';
import { EventPreviewCardService } from './event-preview-card.service';
import {
  EventsService,
  GROUP_EVENTS_LIMIT,
  MY_EVENTS_LIMIT,
  NEXT_EVENT_SCAN_LIMIT,
  PUBLIC_EVENTS_LIMIT,
  SCAN_LIMIT,
} from './events.service';

// the real NotificationService is built in one test; its mails are never rendered here
jest.mock('@/core/email/render', () => ({
  renderEmail: jest.fn().mockResolvedValue('<html>mail</html>'),
}));

const now = new Date('2026-10-23T08:00:00.000Z');

const anEvent = (id: string, approvedCount: number): PublicEvent => ({
  id,
  title: `Akce ${id}`,
  summary: null,
  distanceKm: null,
  startsAt: new Date('2026-10-24T16:00:00.000Z'),
  endsAt: null,
  address: 'Herna Karlín, Křižíkova 52, Praha 8',
  lat: 50.0928,
  lng: 14.4508,
  activity: {
    id: 'a-deskove-hry',
    slug: 'deskove-hry',
    name: 'Deskové hry',
    keywords: ['deskovky'],
    category: { id: 'c-hry', slug: 'hry', name: 'Hry', icon: 'dice' },
  },
  locality: { id: 'l-praha-8', slug: 'praha-8', name: 'Praha 8' },
  organizer: { id: 'u1', name: 'Petra', nickname: 'Petra' },
  group: null,
  minParticipants: 3,
  maxParticipants: 6,
  approvalMode: 'open',
  capacity: computeCapacity(
    { minParticipants: 3, maxParticipants: 6, offAppCount: 0 },
    approvedCount,
  ),
  isPromoted: false,
  imageKey: null,
});

/** As the repository answers: nobody was waiting for the place. */
const withAssigned = <D extends { ok: boolean }>(
  decision: D,
): D & { assigned: string[] } => ({ ...decision, assigned: [] });

describe('EventsService', () => {
  it('passes the filters to the repository with the limit', async () => {
    const repository = mock<EventRepository>();
    const events = [anEvent('e1', 2)];
    repository.findPublicEvents.mockResolvedValue(events);

    const service = new EventsService(
      repository,
      mock<NotificationService>(),
      mock<EventPreviewCardService>(),
    );
    const filters = { localityId: 'l-praha', dateFrom: '2026-10-24' };

    await expect(service.getPublicEvents(filters, {}, now)).resolves.toEqual(
      events,
    );
    expect(repository.findPublicEvents).toHaveBeenCalledWith({
      filters,
      now,
      limit: PUBLIC_EVENTS_LIMIT,
    });
  });

  describe('pages (#374)', () => {
    const serviceWith = (events: PublicEvent[]) => {
      const repository = mock<EventRepository>();
      repository.findPublicEvents.mockResolvedValue(events);
      repository.countInterest.mockResolvedValue(
        new Map([
          ['b', 2],
          ['d', 2],
          ['c', 1],
        ]),
      );
      return {
        repository,
        service: new EventsService(
          repository,
          mock<NotificationService>(),
          mock<EventPreviewCardService>(),
        ),
      };
    };
    const events = ['a', 'b', 'c', 'd', 'e'].map((id) => anEvent(id, 1));

    it('gives a cursor only while more follow, and passes it to the database', async () => {
      const { repository, service } = serviceWith(events.slice(0, 3));

      const first = await service.getPublicEventsPage({}, { limit: 2 }, now);

      expect(first.events.map((event) => event.id)).toEqual(['a', 'b']);
      expect(decodeCursor(first.nextCursor!)).toMatchObject({ id: 'b' });
      expect(repository.findPublicEvents).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 3 }),
      );

      repository.findPublicEvents.mockResolvedValue(events.slice(2, 4));
      const after = decodeCursor(first.nextCursor!);
      const last = await service.getPublicEventsPage(
        {},
        { limit: 2, after },
        now,
      );

      expect(last.nextCursor).toBeNull();
      expect(repository.findPublicEvents).toHaveBeenLastCalledWith(
        expect.objectContaining({ after }),
      );
    });

    it('popular: the pages together are the whole ranking, nothing twice', async () => {
      const { service } = serviceWith(events);
      const seen: string[] = [];
      let after: EventCursor | undefined;
      do {
        const page = await service.getPublicEventsPage(
          {},
          { sort: 'popular', limit: 2, after },
          now,
        );
        seen.push(...page.events.map((event) => event.id));
        after = page.nextCursor ? decodeCursor(page.nextCursor) : undefined;
      } while (after);

      expect(seen).toEqual(['b', 'd', 'c', 'a', 'e']);
    });
  });

  it('Proběhlé: each event gets its average rating, an unrated one none (#61)', async () => {
    const repository = mock<EventRepository>();
    repository.findPublicEvents.mockResolvedValue([
      anEvent('rated', 5),
      anEvent('unrated', 4),
    ]);
    repository.eventRatings.mockResolvedValue(
      new Map([['rated', { average: 4.5, count: 2 }]]),
    );

    const service = new EventsService(
      repository,
      mock<NotificationService>(),
      mock<EventPreviewCardService>(),
    );
    const result = await service.getPublicEvents({ past: true }, {}, now);

    expect(repository.eventRatings).toHaveBeenCalledWith(['rated', 'unrated']);
    expect(result.map((event) => [event.id, event.rating])).toEqual([
      ['rated', { average: 4.5, count: 2 }],
      ['unrated', { average: null, count: 0 }],
    ]);
  });

  it('Proběhlé ignores the occupancy filter: a past event has no places to fill (review #323)', async () => {
    const repository = mock<EventRepository>();
    repository.findPublicEvents.mockResolvedValue([anEvent('full', 6)]);
    repository.eventRatings.mockResolvedValue(new Map());

    const service = new EventsService(
      repository,
      mock<NotificationService>(),
      mock<EventPreviewCardService>(),
    );
    const result = await service.getPublicEvents(
      { past: true, capacity: 'free' },
      {},
      now,
    );

    expect(result.map((event) => event.id)).toEqual(['full']);
  });

  it('upcoming events carry no rating and ask for none', async () => {
    const repository = mock<EventRepository>();
    repository.findPublicEvents.mockResolvedValue([anEvent('e1', 2)]);

    const service = new EventsService(
      repository,
      mock<NotificationService>(),
      mock<EventPreviewCardService>(),
    );
    const [event] = await service.getPublicEvents({}, {}, now);

    expect(event.rating).toBeUndefined();
    expect(repository.eventRatings).not.toHaveBeenCalled();
  });

  it('capacity=missing keeps only events that miss people to reach the minimum', async () => {
    const repository = mock<EventRepository>();
    repository.findPublicEvents.mockResolvedValue([
      anEvent('missing-one', 2),
      anEvent('at-minimum', 3),
      anEvent('nobody-yet', 0),
      anEvent('full', 6),
    ]);

    const service = new EventsService(
      repository,
      mock<NotificationService>(),
      mock<EventPreviewCardService>(),
    );
    const result = await service.getPublicEvents(
      { capacity: 'missing' },
      {},
      now,
    );

    expect(result.map((event) => event.id)).toEqual([
      'missing-one',
      'nobody-yet',
    ]);
  });

  it('capacity=free hides only full events', async () => {
    const repository = mock<EventRepository>();
    repository.findPublicEvents.mockResolvedValue([
      anEvent('missing-one', 2),
      anEvent('at-minimum', 3),
      anEvent('one-place-left', 5),
      anEvent('full', 6),
    ]);

    const service = new EventsService(
      repository,
      mock<NotificationService>(),
      mock<EventPreviewCardService>(),
    );
    const result = await service.getPublicEvents({ capacity: 'free' }, {}, now);

    expect(result.map((event) => event.id)).toEqual([
      'missing-one',
      'at-minimum',
      'one-place-left',
    ]);
  });

  describe('search and distance (#57)', () => {
    const at = (
      id: string,
      lat: number,
      lng: number,
      title = `Akce ${id}`,
    ): PublicEvent => ({
      ...anEvent(id, 2),
      title,
      lat,
      lng,
    });
    const praha8 = { lat: 50.1103, lng: 14.4734 };

    it('finds by the title and the activity keywords without diacritics, before the limit', async () => {
      const repository = mock<EventRepository>();
      const others = Array.from({ length: PUBLIC_EVENTS_LIMIT }, (_, i) => ({
        ...at(`other-${i}`, 50.1, 14.47, 'Kvíz'),
        activity: {
          ...anEvent('x', 1).activity,
          name: 'Pub kvíz',
          keywords: ['kviz'],
        },
      }));
      repository.findPublicEvents.mockResolvedValue([
        ...others,
        at('beh', 50.1, 14.47, 'Večerní běh Letnou'),
        {
          ...at('desk', 50.1, 14.47, 'Středa'),
          activity: { ...anEvent('x', 1).activity, keywords: ['deskovky'] },
        },
      ]);
      const service = new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      );

      const byTitle = await service.getPublicEvents({ q: 'BEH letn' }, {}, now);
      expect(byTitle.map((event) => event.id)).toEqual(['beh']);
      expect(repository.findPublicEvents).toHaveBeenCalledWith(
        expect.objectContaining({ limit: SCAN_LIMIT }),
      );
      const byKeyword = await service.getPublicEvents(
        { q: 'deskovk' },
        {},
        now,
      );
      expect(byKeyword.map((event) => event.id)).toContain('desk');
    });

    it('keeps the circle exact and gives each event its distance', async () => {
      const repository = mock<EventRepository>();
      repository.findPublicEvents.mockResolvedValue([
        at('letna', 50.0985, 14.4222), // 3.9 km
        at('corner', 50.19, 14.6), // inside the rectangle, 12.6 km away
      ]);
      const service = new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      );

      const result = await service.getPublicEvents(
        { point: praha8, radiusKm: 10 },
        {},
        now,
      );

      expect(result).toEqual([
        expect.objectContaining({ id: 'letna', distanceKm: 3.9 }),
      ]);
    });

    it('compares the exact distance with the circle, rounds only the answer', async () => {
      const repository = mock<EventRepository>();
      // 10.04 km due north: shown as 10 km, but outside „+10 km“
      const north = (km: number): number =>
        praha8.lat + (km / 6371) * (180 / Math.PI);
      repository.findPublicEvents.mockResolvedValue([
        at('edge-in', north(9.96), praha8.lng),
        at('edge-out', north(10.04), praha8.lng),
      ]);
      const service = new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      );

      const result = await service.getPublicEvents(
        { point: praha8, radiusKm: 10 },
        {},
        now,
      );

      expect(result.map((event) => [event.id, event.distanceKm])).toEqual([
        ['edge-in', 10],
      ]);
    });

    it('orders by distance, nearest first', async () => {
      const repository = mock<EventRepository>();
      repository.findPublicEvents.mockResolvedValue([
        at('far', 50.0985, 14.4222),
        at('near', 50.111, 14.474),
      ]);
      const service = new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      );

      const result = await service.getPublicEvents(
        { point: praha8 },
        { sort: 'distance' },
        now,
      );

      expect(result.map((event) => [event.id, event.distanceKm])).toEqual([
        ['near', 0.1],
        ['far', 3.9],
      ]);
    });

    it('gives distances on the plain list too, without scanning', async () => {
      const repository = mock<EventRepository>();
      repository.findPublicEvents.mockResolvedValue([
        at('letna', 50.0985, 14.4222),
      ]);
      const service = new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      );

      const result = await service.getPublicEvents({ point: praha8 }, {}, now);

      expect(result[0].distanceKm).toBe(3.9);
      expect(repository.findPublicEvents).toHaveBeenCalledWith(
        expect.objectContaining({ limit: PUBLIC_EVENTS_LIMIT }),
      );
    });
  });

  it('the capacity filter applies before the limit, so matches are not cut off', async () => {
    const repository = mock<EventRepository>();
    const complete = Array.from({ length: PUBLIC_EVENTS_LIMIT }, (_, i) =>
      anEvent(`complete-${i}`, 3),
    );
    const missing = Array.from({ length: PUBLIC_EVENTS_LIMIT + 5 }, (_, i) =>
      anEvent(`missing-${i}`, 1),
    );
    repository.findPublicEvents.mockResolvedValue([...complete, ...missing]);

    const service = new EventsService(
      repository,
      mock<NotificationService>(),
      mock<EventPreviewCardService>(),
    );
    const result = await service.getPublicEvents(
      { capacity: 'missing' },
      {},
      now,
    );

    expect(repository.findPublicEvents).toHaveBeenCalledWith({
      filters: { capacity: 'missing' },
      now,
      limit: SCAN_LIMIT,
    });
    expect(result).toHaveLength(PUBLIC_EVENTS_LIMIT);
    expect(result.every((event) => event.id.startsWith('missing-'))).toBe(true);
  });

  it('a limit cuts the soonest events in the database and counts no interest', async () => {
    const repository = mock<EventRepository>();
    repository.findPublicEvents.mockResolvedValue([anEvent('e1', 2)]);

    const service = new EventsService(
      repository,
      mock<NotificationService>(),
      mock<EventPreviewCardService>(),
    );
    await service.getPublicEvents({}, { limit: 6 }, now);

    expect(repository.findPublicEvents).toHaveBeenCalledWith({
      filters: {},
      now,
      limit: 6,
    });
    expect(repository.countInterest).not.toHaveBeenCalled();
  });

  describe('sort=popular (#156)', () => {
    it('ranks every visible event by interest before the limit, so a later busy event is not cut off', async () => {
      const repository = mock<EventRepository>();
      // the repository answers soonest first
      repository.findPublicEvents.mockResolvedValue(
        ['e1', 'e2', 'e3', 'e4', 'e5'].map((id) => anEvent(id, 1)),
      );
      repository.countInterest.mockResolvedValue(
        new Map([
          ['e1', 1],
          ['e3', 4],
          ['e5', 9],
        ]),
      );
      const filters = { localityId: 'l-praha' };

      const service = new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      );
      const result = await service.getPublicEvents(
        filters,
        { sort: 'popular', limit: 3 },
        now,
      );

      expect(result.map((event) => event.id)).toEqual(['e5', 'e3', 'e1']);
      expect(repository.findPublicEvents).toHaveBeenCalledWith({
        filters,
        now,
        limit: SCAN_LIMIT,
      });
      expect(repository.countInterest).toHaveBeenCalledWith(filters, now);
    });

    it('with a capacity filter ranks only the matching events', async () => {
      const repository = mock<EventRepository>();
      repository.findPublicEvents.mockResolvedValue([
        anEvent('full', 6),
        anEvent('one-place-left', 5),
        anEvent('free', 2),
      ]);
      repository.countInterest.mockResolvedValue(
        new Map([
          ['full', 8],
          ['one-place-left', 5],
          ['free', 6],
        ]),
      );

      const service = new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      );
      const result = await service.getPublicEvents(
        { capacity: 'free' },
        { sort: 'popular' },
        now,
      );

      expect(result.map((event) => event.id)).toEqual([
        'free',
        'one-place-left',
      ]);
    });
  });
});

const aDetail = (overrides: Partial<EventDetail> = {}): EventDetail => ({
  ...anEvent('e1', 2),
  description: 'Hrajeme Carcassonne a Azul, hry půjčíme.',
  approvalMode: 'open',
  emailOnJoin: false,
  visibility: 'public',
  status: 'published',
  cancelReason: null,
  priceCzk: null,
  level: null,
  whatToBring: null,
  ...overrides,
});

// someone else (u1) created it; u9 is in the group
const groupEventDetail = (overrides: Partial<EventDetail> = {}): EventDetail =>
  aDetail({ group: { id: 'g1', name: 'Deskovkáři Karlín' }, ...overrides });

const participants = [
  { id: 'u2', name: 'Jana Malá', nickname: 'Jana' },
  { id: 'u3', name: 'Tomáš Dvořák', nickname: 'Tomáš' },
];

describe('EventsService.getEventDetail', () => {
  const setup = (
    detail: EventDetail | null,
  ): { repository: MockProxy<EventRepository>; service: EventsService } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.findGroupStanding.mockResolvedValue(null);
    return {
      repository,
      service: new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('a visitor gets the count, not the names', async () => {
    const { repository, service } = setup(aDetail());

    const result = await service.getEventDetail('e1', null, now);

    expect(result.capacity.approvedCount).toBe(2);
    expect(result.participants).toBeNull();
    expect(result.viewerSignedIn).toBe(false);
    expect(repository.findApprovedParticipants).not.toHaveBeenCalled();
    expect(repository.findEventDetail).toHaveBeenCalledWith('e1', now);
  });

  describe('until when it is topped and promoted', () => {
    const placement = {
      promotedUntil: new Date('2026-10-24T10:00:00.000Z'),
      recommendedUntil: new Date('2026-10-23T10:00:00.000Z'),
    };

    it('the organizer gets both ends', async () => {
      const { repository, service } = setup(aDetail());
      repository.findPlacement.mockResolvedValue(placement);

      await expect(
        service.getEventDetail('e1', 'u1', now),
      ).resolves.toMatchObject(placement);
      expect(repository.findPlacement).toHaveBeenCalledWith('e1', now);
    });

    it.each([
      ['a visitor', null],
      ['a fellow admin of the group', 'u9'],
    ])('%s doesn’t, and it isn’t even read', async (_, viewerId) => {
      const { repository, service } = setup(
        aDetail({ group: { id: 'g1', name: 'Deskovkáři Karlín' } }),
      );
      repository.findGroupStanding.mockResolvedValue('admin');
      repository.findPlacement.mockResolvedValue(placement);

      await expect(
        service.getEventDetail('e1', viewerId, now),
      ).resolves.toMatchObject({ promotedUntil: null, recommendedUntil: null });
      expect(repository.findPlacement).not.toHaveBeenCalled();
    });
  });

  describe('who gets the names (#174)', () => {
    const groupEvent = (): EventDetail =>
      aDetail({ group: { id: 'g1', name: 'Deskovkáři Karlín' } });

    it('the organizer, without a place of their own', async () => {
      const { repository, service } = setup(aDetail());

      const result = await service.getEventDetail('e1', 'u1', now);

      expect(result.participants).toEqual(participants);
      expect(result.capacity.approvedCount).toBe(2);
      expect(repository.findApprovedParticipants).toHaveBeenCalledWith('e1');
    });

    it('an approved participant', async () => {
      const { repository, service } = setup(aDetail());
      repository.findParticipationStatus.mockResolvedValue('approved');

      const result = await service.getEventDetail('e1', 'u9', now);

      expect(result.participants).toEqual(participants);
      expect(result.myParticipation).toBe('approved');
      expect(repository.findParticipationStatus).toHaveBeenCalledWith(
        'e1',
        'u9',
      );
    });

    it('a signed-in user without a place does not get them', async () => {
      const { repository, service } = setup(aDetail());

      const result = await service.getEventDetail('e1', 'u9', now);

      expect(result.participants).toBeNull();
      // still told apart from a visitor, so the app doesn't take it for an expired session
      expect(result.viewerSignedIn).toBe(true);
      expect(result.capacity.approvedCount).toBe(2);
      expect(result.capacity.missingToMin).toBe(1);
      expect(repository.findApprovedParticipants).not.toHaveBeenCalled();
    });

    it('not a waiting applicant', async () => {
      const { repository, service } = setup(aDetail());
      repository.findParticipationStatus.mockResolvedValue('pending');

      const result = await service.getEventDetail('e1', 'u9', now);

      expect(result.participants).toBeNull();
      expect(result.myParticipation).toBe('pending');
      expect(repository.findApprovedParticipants).not.toHaveBeenCalled();
    });

    it.each(['withdrawn', 'removed', 'rejected'] as const)(
      'not a %s participant',
      async (status) => {
        const { repository, service } = setup(aDetail());
        repository.findParticipationStatus.mockResolvedValue(status);

        const result = await service.getEventDetail('e1', 'u9', now);

        expect(result.participants).toBeNull();
        expect(repository.findApprovedParticipants).not.toHaveBeenCalled();
      },
    );

    it.each(['member', 'admin'] as const)(
      "an active %s of the event's group, without a place",
      async (role) => {
        const { repository, service } = setup(groupEvent());
        repository.findGroupStanding.mockResolvedValue(role);

        const result = await service.getEventDetail('e1', 'u9', now);

        expect(result.participants).toEqual(participants);
        expect(repository.findGroupStanding).toHaveBeenCalledWith('g1', 'u9');
      },
    );

    it("not a pending, blocked or former member of the event's group", async () => {
      const { repository, service } = setup(groupEvent());
      repository.findGroupStanding.mockResolvedValue(null);

      const result = await service.getEventDetail('e1', 'u9', now);

      expect(result.participants).toBeNull();
      expect(repository.findApprovedParticipants).not.toHaveBeenCalled();
    });

    it('not a visitor of a group event, and the group is not looked up', async () => {
      const { repository, service } = setup(groupEvent());

      const result = await service.getEventDetail('e1', null, now);

      expect(result.participants).toBeNull();
      expect(repository.findGroupStanding).not.toHaveBeenCalled();
      expect(repository.findParticipationStatus).not.toHaveBeenCalled();
    });

    it('a full event shows a visitor it is full, without the names', async () => {
      const { service } = setup(
        aDetail({
          capacity: computeCapacity(
            { minParticipants: 3, maxParticipants: 6, offAppCount: 0 },
            6,
          ),
        }),
      );

      const result = await service.getEventDetail('e1', null, now);

      expect(result.participants).toBeNull();
      expect(result.capacity).toMatchObject({ approvedCount: 6, isFull: true });
    });
  });

  it('an unknown event is 404', async () => {
    const { service } = setup(null);

    await expect(service.getEventDetail('nope', null, now)).rejects.toThrow(
      NotFoundException,
    );
  });

  it.each(['hidden', 'deleted'] as const)(
    'a %s event is 404, even for its organizer',
    async (status) => {
      const { service } = setup(aDetail({ status }));

      await expect(service.getEventDetail('e1', 'u1', now)).rejects.toThrow(
        NotFoundException,
      );
    },
  );

  it('a cancelled event is returned with its reason', async () => {
    const { service } = setup(
      aDetail({ status: 'cancelled', cancelReason: 'Herna má zavřeno' }),
    );

    await expect(
      service.getEventDetail('e1', null, now),
    ).resolves.toMatchObject({
      status: 'cancelled',
      cancelReason: 'Herna má zavřeno',
    });
  });

  it('a private event is open to anyone with the link, visitors included', async () => {
    const { service } = setup(aDetail({ visibility: 'private' }));

    await expect(
      service.getEventDetail('e1', null, now),
    ).resolves.toMatchObject({ id: 'e1', visibility: 'private' });
  });

  describe('a members-only event', () => {
    const membersOnly = (): EventDetail =>
      aDetail({
        visibility: 'members',
        group: { id: 'g1', name: 'Deskovkáři Karlín' },
      });

    it('is 401 UNAUTHENTICATED for a visitor, without the group', async () => {
      const { repository, service } = setup(membersOnly());

      const error = (await service
        .getEventDetail('e1', null, now)
        .catch((e: unknown) => e)) as UnauthorizedException;

      expect(error).toBeInstanceOf(UnauthorizedException);
      expect(error.getResponse()).toEqual({
        code: 'UNAUTHENTICATED',
        message: expect.any(String),
      });
      expect(repository.findGroupStanding).not.toHaveBeenCalled();
    });

    it('is 403 MEMBERS_ONLY with only the groupId for a signed-in user outside the group', async () => {
      const { repository, service } = setup(membersOnly());

      const error = (await service
        .getEventDetail('e1', 'u9', now)
        .catch((e: unknown) => e)) as ForbiddenException;

      expect(error).toBeInstanceOf(ForbiddenException);
      // nothing about the event itself (B-026, review #215)
      expect(error.getResponse()).toEqual({
        code: 'MEMBERS_ONLY',
        message: expect.any(String),
        groupId: 'g1',
      });
      expect(repository.findGroupStanding).toHaveBeenCalledWith('g1', 'u9');
    });

    it('a public event of the group is 404 for a user the group blocked too (#63)', async () => {
      const { repository, service } = setup(groupEventDetail());
      repository.findGroupStanding.mockResolvedValue('blocked');

      await expect(
        service.getEventDetail('e1', 'u9', now),
      ).rejects.toBeInstanceOf(NotFoundException);
      // a visitor still sees it: the block is the signed-in user's
      await expect(
        service.getEventDetail('e1', null, now),
      ).resolves.toBeDefined();
    });

    it('is 404 for a user the group blocked (#63): nothing to ask for', async () => {
      const { repository, service } = setup(membersOnly());
      repository.findGroupStanding.mockResolvedValue('blocked');

      await expect(
        service.getEventDetail('e1', 'u9', now),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('is shown to an active member of the group, with the names', async () => {
      const { repository, service } = setup(membersOnly());
      repository.findGroupStanding.mockResolvedValue('member');

      const result = await service.getEventDetail('e1', 'u9', now);

      expect(result.id).toBe('e1');
      expect(result.participants).toEqual(participants);
    });

    it('is shown to its organizer', async () => {
      const { repository, service } = setup(membersOnly());

      await expect(
        service.getEventDetail('e1', 'u1', now),
      ).resolves.toMatchObject({ id: 'e1' });
      expect(repository.findGroupStanding).not.toHaveBeenCalled();
    });

    it('without a group is 404 for anyone but its organizer', async () => {
      const { service } = setup(
        aDetail({ visibility: 'members', group: null }),
      );

      await expect(service.getEventDetail('e1', 'u9', now)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});

describe('EventsService.getLinkPreview (link preview, #511)', () => {
  const ID = 'cmi4q2x7k0001s60h8d2b3f9z';
  const setup = (
    detail: EventDetail | null,
  ): { repository: MockProxy<EventRepository>; service: EventsService } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    return {
      repository,
      service: new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('a public event: its title and facts, looked up without a viewer', async () => {
    const { repository, service } = setup(aDetail());

    const html = await service.getLinkPreview(ID, 'https://hobbyhub.test', now);

    expect(html).toContain('<meta property="og:title" content="Akce e1" />');
    expect(html).toContain('Herna Karlín · Praha 8 · 2 z 6 · chybí 1');
    expect(repository.findEventDetail).toHaveBeenCalledWith(ID, now);
    expect(repository.findParticipationStatus).not.toHaveBeenCalled();
  });

  it.each(['private', 'members'] as const)(
    'a %s event: the generic preview, no error',
    async (visibility) => {
      const { service } = setup(aDetail({ visibility }));

      const html = await service.getLinkPreview(
        ID,
        'https://hobbyhub.test',
        now,
      );

      expect(html).toContain('content="HobbyHub – akce a parťáci na koníčky"');
      expect(html).not.toContain('Akce e1');
      expect(html).not.toContain('Herna');
    },
  );

  it('no such event: the generic preview, no error', async () => {
    const { service } = setup(null);

    await expect(
      service.getLinkPreview(ID, 'https://hobbyhub.test', now),
    ).resolves.toContain('content="HobbyHub – akce a parťáci na koníčky"');
  });

  it('a malformed id: the generic preview without a query', async () => {
    const { repository, service } = setup(aDetail());

    await expect(
      service.getLinkPreview('nope', 'https://hobbyhub.test', now),
    ).resolves.toContain('content="HobbyHub – akce a parťáci na koníčky"');
    expect(repository.findEventDetail).not.toHaveBeenCalled();
  });
});

describe('EventsService.createEvent', () => {
  const newEvent = (overrides: Partial<NewEvent> = {}): NewEvent => ({
    title: 'Deskovky po práci',
    description: null,
    activityId: 'a-deskove-hry',
    localityId: 'l-praha-8',
    lat: 50.0928,
    lng: 14.4508,
    address: 'Herna Karlín, Křižíkova 52, Praha 8',
    startsAt: new Date('2026-10-24T16:00:00.000Z'),
    endsAt: null,
    minParticipants: 3,
    maxParticipants: 6,
    offAppCount: 0,
    approvalMode: 'open',
    emailOnJoin: false,
    groupId: null,
    visibility: 'public',
    priceCzk: null,
    level: null,
    whatToBring: null,
    ...overrides,
  });

  const setup = (
    refs = { activity: true, locality: true },
  ): {
    repository: MockProxy<EventRepository>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.catalogRefsExist.mockResolvedValue(refs);
    repository.createEvent.mockResolvedValue({ ok: true, id: 'e-new' });
    repository.findEventDetail.mockResolvedValue(
      aDetail({
        id: 'e-new',
        organizer: { id: 'u1', name: 'Petra', nickname: 'Petra' },
      }),
    );
    repository.findApprovedParticipants.mockResolvedValue([]);
    return {
      repository,
      service: new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('passes the practical facts to the repository and returns them in the detail (#543)', async () => {
    const { repository, service } = setup();
    repository.findEventDetail.mockResolvedValue(
      aDetail({
        id: 'e-new',
        priceCzk: 0,
        level: 'beginner',
        whatToBring: 'Pití',
      }),
    );
    const event = newEvent({
      priceCzk: 0,
      level: 'beginner',
      whatToBring: 'Pití',
    });

    const result = await service.createEvent(event, 'u1', now);

    expect(repository.createEvent).toHaveBeenCalledWith(
      event,
      'u1',
      now,
      false,
    );
    expect(result).toMatchObject({
      priceCzk: 0,
      level: 'beginner',
      whatToBring: 'Pití',
    });
  });

  describe('„Dát vědět lidem z minula“ (QA-A062)', () => {
    const past = (organizerId: string) =>
      aDetail({
        id: 'e-old',
        startsAt: new Date(now.getTime() - 7 * 86_400_000),
        endsAt: new Date(now.getTime() - 7 * 86_400_000 + 7_200_000),
        organizer: { id: organizerId, name: 'Petra', nickname: 'Petra' },
      });
    const withSource = (
      repository: MockProxy<EventRepository>,
      source: ReturnType<typeof aDetail>,
    ): void => {
      const created = aDetail({
        id: 'e-new',
        organizer: { id: 'u1', name: 'Petra', nickname: 'Petra' },
      });
      repository.findEventDetail.mockImplementation((id) =>
        Promise.resolve(id === 'e-old' ? source : created),
      );
      repository.hasNotifiedPast.mockResolvedValue(false);
      repository.claimPastNotify.mockResolvedValue(true);
    };

    it('tells who went to the past event, after the new one is written', async () => {
      const repository = setup().repository;
      const notifications = mock<NotificationService>();
      const service = new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      );
      withSource(repository, past('u1'));

      await service.createEvent(newEvent(), 'u1', now, 'e-old');

      expect(repository.createEvent).toHaveBeenCalled();
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'event-repeated',
        eventId: 'e-new',
        fromEventId: 'e-old',
      });
    });

    it('lets the past event be used once: a second new event is refused before writing (review #735)', async () => {
      const repository = setup().repository;
      const notifications = mock<NotificationService>();
      const service = new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      );
      withSource(repository, past('u1'));
      repository.hasNotifiedPast.mockResolvedValue(true);

      await expect(
        service.createEvent(newEvent(), 'u1', now, 'e-old'),
      ).rejects.toThrow(BadRequestException);
      expect(repository.createEvent).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('sends nothing when another new event claimed the past one first (review #735)', async () => {
      const repository = setup().repository;
      const notifications = mock<NotificationService>();
      const service = new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      );
      withSource(repository, past('u1'));
      repository.claimPastNotify.mockResolvedValue(false);

      await service.createEvent(newEvent(), 'u1', now, 'e-old');

      expect(repository.claimPastNotify).toHaveBeenCalledWith('e-old', now);
      expect(repository.createEvent).toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it("refuses someone else's event, and one not over yet, before writing anything", async () => {
      const repository = setup().repository;
      const notifications = mock<NotificationService>();
      const service = new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      );
      withSource(repository, past('u2'));

      await expect(
        service.createEvent(newEvent(), 'u1', now, 'e-old'),
      ).rejects.toMatchObject({ response: { code: 'NOT_ORGANIZER' } });

      withSource(
        repository,
        aDetail({
          id: 'e-old',
          startsAt: new Date(now.getTime() + 86_400_000),
          organizer: { id: 'u1', name: 'Petra', nickname: 'Petra' },
        }),
      );
      await expect(
        service.createEvent(newEvent(), 'u1', now, 'e-old'),
      ).rejects.toThrow(BadRequestException);
      expect(repository.createEvent).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('refuses a cancelled event, though its time is over: it never took place', async () => {
      const repository = setup().repository;
      const notifications = mock<NotificationService>();
      const service = new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      );
      withSource(repository, {
        ...past('u1'),
        status: 'cancelled',
        cancelReason: 'Prší',
      });

      await expect(
        service.createEvent(newEvent(), 'u1', now, 'e-old'),
      ).rejects.toThrow(BadRequestException);
      expect(repository.createEvent).not.toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });
  });

  it('creates the event with the signed-in user as organizer and returns its detail', async () => {
    const { repository, service } = setup();
    const event = newEvent();

    const result = await service.createEvent(event, 'u1', now);

    expect(repository.createEvent).toHaveBeenCalledWith(
      event,
      'u1',
      now,
      false,
    );
    expect(result).toMatchObject({ id: 'e-new', organizer: { id: 'u1' } });
    // the organizer sees the new event as a signed-in user: names, not just a count
    expect(result.participants).toEqual([]);
  });

  it('a start in the past (or now) is 400 and nothing is created', async () => {
    const { repository, service } = setup();

    await expect(
      service.createEvent(newEvent({ startsAt: now }), 'u1', now),
    ).rejects.toThrow(BadRequestException);
    expect(repository.createEvent).not.toHaveBeenCalled();
  });

  it('three years ahead or three weeks long is 400 in Czech, nothing created (QA-A029)', async () => {
    const { repository, service } = setup();
    const farAhead = new Date(now.getTime() + 3 * 365 * 24 * 3_600_000);
    const start = new Date(now.getTime() + 24 * 3_600_000);

    for (const event of [
      newEvent({ startsAt: farAhead }),
      newEvent({
        startsAt: start,
        endsAt: new Date(start.getTime() + 21 * 24 * 3_600_000),
      }),
    ]) {
      const error = (await service
        .createEvent(event, 'u1', now)
        .catch((e: unknown) => e)) as BadRequestException;
      expect(error).toBeInstanceOf(BadRequestException);
      expect(JSON.stringify(error.getResponse())).toMatch(
        /nejvýš 2 roky dopředu|nejvýš 14 dní/,
      );
    }
    expect(repository.createEvent).not.toHaveBeenCalled();
  });

  it('an unknown activity or locality is 400 saying which, in Czech', async () => {
    const { repository, service } = setup({ activity: false, locality: true });

    const error = (await service
      .createEvent(newEvent(), 'u1', now)
      .catch((e: unknown) => e)) as BadRequestException;

    expect(error).toBeInstanceOf(BadRequestException);
    expect(JSON.stringify(error.getResponse())).toContain('Neznámá aktivita.');
    expect(repository.createEvent).not.toHaveBeenCalled();
  });

  it("a person's own event cannot be members-only (400)", async () => {
    const { repository, service } = setup();

    await expect(
      service.createEvent(newEvent({ visibility: 'members' }), 'u1', now),
    ).rejects.toThrow(BadRequestException);
    expect(repository.createEvent).not.toHaveBeenCalled();
  });

  describe("a group's event (B-055)", () => {
    const groupEvent = (overrides: Partial<NewEvent> = {}): NewEvent =>
      newEvent({ groupId: 'g1', visibility: 'members', ...overrides });

    const group = {
      activityId: 'a-deskove-hry',
      status: 'active' as const,
      role: 'admin' as const,
    };

    it('an admin of the group creates it, members-only too', async () => {
      const { repository, service } = setup();
      repository.findGroupForEvent.mockResolvedValue(group);
      const event = groupEvent();

      await service.createEvent(event, 'u1', now);

      expect(repository.findGroupForEvent).toHaveBeenCalledWith('g1', 'u1');
      expect(repository.createEvent).toHaveBeenCalledWith(
        event,
        'u1',
        now,
        false,
      );
    });

    it('a change from Plus to a free event needs a new confirmation', async () => {
      const { repository, service } = setup();
      repository.findGroupForEvent.mockResolvedValue(group);
      repository.createEvent.mockResolvedValue({
        ok: false,
        refusal: 'CREDIT_SOURCE_CHANGED',
      });
      const event = groupEvent();

      const error = (await service
        .createEvent(event, 'u1', now, undefined, true)
        .catch((e: unknown) => e)) as HttpException;

      expect(repository.createEvent).toHaveBeenCalledWith(
        event,
        'u1',
        now,
        true,
      );
      expect(error.getStatus()).toBe(409);
      expect(error.getResponse()).toMatchObject({
        code: 'CREDIT_SOURCE_CHANGED',
      });
      expect(repository.findEventDetail).not.toHaveBeenCalled();
    });

    it('members-only with the free ones used up and no Plus is 402 PLUS_REQUIRED', async () => {
      const { repository, service } = setup();
      repository.findGroupForEvent.mockResolvedValue(group);
      repository.createEvent.mockResolvedValue({
        ok: false,
        refusal: 'PLUS_REQUIRED',
      });

      const error = (await service
        .createEvent(groupEvent(), 'u1', now)
        .catch((e: unknown) => e)) as HttpException;

      expect(error.getStatus()).toBe(402);
      expect(error.getResponse()).toMatchObject({ code: 'PLUS_REQUIRED' });
      expect(repository.findEventDetail).not.toHaveBeenCalled();
    });

    it.each([
      ['a regular member', 'member'],
      ['someone outside the group', null],
    ] as const)('%s gets 403 NOT_GROUP_ADMIN', async (_who, role) => {
      const { repository, service } = setup();
      repository.findGroupForEvent.mockResolvedValue({ ...group, role });

      const error = (await service
        .createEvent(groupEvent(), 'u9', now)
        .catch((e: unknown) => e)) as ForbiddenException;

      expect(error).toBeInstanceOf(ForbiddenException);
      expect(error.getResponse()).toMatchObject({ code: 'NOT_GROUP_ADMIN' });
      expect(repository.createEvent).not.toHaveBeenCalled();
    });

    it('a deactivated group is 409 GROUP_INACTIVE', async () => {
      const { repository, service } = setup();
      repository.findGroupForEvent.mockResolvedValue({
        ...group,
        status: 'inactive',
      });

      await expect(
        service.createEvent(groupEvent(), 'u1', now),
      ).rejects.toThrow(ConflictException);
      expect(repository.createEvent).not.toHaveBeenCalled();
    });

    it('a group deactivated between the check and the write is 409, not a published event (review #264)', async () => {
      const { repository, service } = setup();
      repository.findGroupForEvent.mockResolvedValue(group);
      repository.createEvent.mockResolvedValue({
        ok: false,
        refusal: 'GROUP_INACTIVE',
      });

      const error = (await service
        .createEvent(groupEvent(), 'u1', now)
        .catch((e: unknown) => e)) as ConflictException;

      expect(error).toBeInstanceOf(ConflictException);
      expect(error.getResponse()).toMatchObject({ code: 'GROUP_INACTIVE' });
      expect(repository.findEventDetail).not.toHaveBeenCalled();
    });

    it('an unknown group is 400', async () => {
      const { repository, service } = setup();
      repository.findGroupForEvent.mockResolvedValue(null);

      await expect(
        service.createEvent(groupEvent(), 'u1', now),
      ).rejects.toThrow(BadRequestException);
      expect(repository.createEvent).not.toHaveBeenCalled();
    });

    it("another activity than the group's is 400", async () => {
      const { repository, service } = setup();
      repository.findGroupForEvent.mockResolvedValue(group);

      await expect(
        service.createEvent(groupEvent({ activityId: 'a-sachy' }), 'u1', now),
      ).rejects.toThrow(BadRequestException);
      expect(repository.createEvent).not.toHaveBeenCalled();
    });
  });
});

describe('EventsService.cancelEvent', () => {
  const setup = (
    detail: EventDetail = aDetail(),
  ): {
    repository: MockProxy<EventRepository>;
    notifications: MockProxy<NotificationService>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.cancelEvent.mockResolvedValue(true);
    const notifications = mock<NotificationService>();
    return {
      repository,
      notifications,
      service: new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('of two cancels at once, the one that lost the write gets 409', async () => {
    const { repository, service } = setup();
    repository.cancelEvent.mockResolvedValue(false);
    // re-read after the lost write: the other cancel got there first
    repository.findEventDetail
      .mockResolvedValueOnce(aDetail())
      .mockResolvedValue(aDetail({ status: 'cancelled' }));

    await expect(
      service.cancelEvent('e1', 'u1', 'Druhý pokus', now),
    ).rejects.toThrow(ConflictException);
  });

  it('the organizer cancels with the reason; the event is marked, not deleted', async () => {
    const { repository, service } = setup();

    await service.cancelEvent('e1', 'u1', 'Herna má zavřeno.', now);

    expect(repository.cancelEvent).toHaveBeenCalledWith(
      'e1',
      'Herna má zavřeno.',
      now,
    );
  });

  it('anyone else gets 403 and nothing changes', async () => {
    const { repository, service } = setup();

    await expect(
      service.cancelEvent('e1', 'u9', 'Nechci', now),
    ).rejects.toThrow(ForbiddenException);
    expect(repository.cancelEvent).not.toHaveBeenCalled();
  });

  it("any admin of the event's group cancels it, not a regular member (B-055)", async () => {
    const admin = setup(groupEventDetail());
    admin.repository.findGroupStanding.mockResolvedValue('admin');
    await admin.service.cancelEvent('e1', 'u9', 'Herna má zavřeno.', now);
    expect(admin.repository.cancelEvent).toHaveBeenCalled();

    const member = setup(groupEventDetail());
    member.repository.findGroupStanding.mockResolvedValue('member');
    await expect(
      member.service.cancelEvent('e1', 'u9', 'Nechci', now),
    ).rejects.toThrow(ForbiddenException);
    expect(member.repository.cancelEvent).not.toHaveBeenCalled();
  });

  it('an already cancelled or started event is 409', async () => {
    const cancelled = setup(aDetail({ status: 'cancelled' }));
    await expect(
      cancelled.service.cancelEvent('e1', 'u1', 'Znovu', now),
    ).rejects.toThrow(ConflictException);

    const started = setup(aDetail({ startsAt: now }));
    await expect(
      started.service.cancelEvent('e1', 'u1', 'Pozdě', now),
    ).rejects.toThrow(ConflictException);
    expect(started.repository.cancelEvent).not.toHaveBeenCalled();
  });

  it('an event the user may not see is 404', async () => {
    const { repository, service } = setup(aDetail({ status: 'hidden' }));

    await expect(service.cancelEvent('e1', 'u1', 'Důvod', now)).rejects.toThrow(
      NotFoundException,
    );
    expect(repository.cancelEvent).not.toHaveBeenCalled();
  });
});

describe('EventsService participation', () => {
  const setup = (
    detail: EventDetail = aDetail(),
  ): {
    repository: MockProxy<EventRepository>;
    notifications: MockProxy<NotificationService>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.findGroupStanding.mockResolvedValue(null);
    const notifications = mock<NotificationService>();
    return {
      repository,
      notifications,
      service: new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('the detail tells a signed-in user their own participation; a withdrawn one is none', async () => {
    const { repository, service } = setup();

    repository.findParticipationStatus.mockResolvedValue('approved');
    await expect(
      service.getEventDetail('e1', 'u9', now),
    ).resolves.toMatchObject({ myParticipation: 'approved' });

    repository.findParticipationStatus.mockResolvedValue('withdrawn');
    await expect(
      service.getEventDetail('e1', 'u9', now),
    ).resolves.toMatchObject({ myParticipation: null });

    await expect(
      service.getEventDetail('e1', null, now),
    ).resolves.toMatchObject({ myParticipation: null });
  });

  it('join decides with the rules at „now“ and returns the updated detail', async () => {
    const { repository, service } = setup();
    repository.join.mockImplementation(async (_e, _u, _m, decide) =>
      decide({
        eventStatus: 'published',
        startsAt: new Date('2026-10-24T16:00:00.000Z'),
        approvalMode: 'open',
        maxParticipants: 6,
        isOrganizer: false,
        isOutsideGroup: false,
        existingStatus: null,
        approvedCount: 2,
        offAppCount: 0,
      }),
    );
    repository.findParticipationStatus.mockResolvedValue('approved');

    const result = await service.join('e1', 'u9', 'Ahoj', now);

    expect(repository.join).toHaveBeenCalledWith(
      'e1',
      'u9',
      'Ahoj',
      expect.any(Function),
    );
    expect(result.myParticipation).toBe('approved');
  });

  it('a refusal is 409 with its code and a Czech message, e.g. a full event', async () => {
    const { repository, service } = setup();
    repository.join.mockResolvedValue({ ok: false, refusal: 'EVENT_FULL' });

    const error = (await service
      .join('e1', 'u9', null, now)
      .catch((e: unknown) => e)) as ConflictException;

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toEqual({
      code: 'EVENT_FULL',
      message: 'Akce je plná.',
    });
  });

  it('left the group in another tab while joining: the check under the lock is 403 MEMBERS_ONLY (#266)', async () => {
    const { repository, service } = setup();
    repository.join.mockResolvedValue({ ok: false, refusal: 'MEMBERS_ONLY' });

    const error = (await service
      .join('e1', 'u9', null, now)
      .catch((e: unknown) => e)) as ForbiddenException;

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error.getResponse()).toEqual({
      code: 'MEMBERS_ONLY',
      message: 'Akce je jen pro členy skupiny.',
    });
  });

  it('a members-only event of a group the user is not in is 403, and nothing is joined', async () => {
    const { repository, service } = setup(
      aDetail({ visibility: 'members', group: { id: 'g1', name: 'Skupina' } }),
    );

    await expect(service.join('e1', 'u9', null, now)).rejects.toThrow(
      ForbiddenException,
    );
    expect(repository.join).not.toHaveBeenCalled();
  });

  it('leaving when not in is 409 NOT_JOINED', async () => {
    const { repository, service } = setup();
    repository.leave.mockResolvedValue({ ok: false, refusal: 'NOT_JOINED' });

    await expect(service.leave('e1', 'u9', now)).rejects.toThrow(
      ConflictException,
    );
  });

  it('leaving frees the place: the detail comes back without the participation', async () => {
    const { repository, service } = setup();
    repository.leave.mockResolvedValue({ ok: true, assigned: [] });
    repository.findParticipationStatus.mockResolvedValue('withdrawn');

    await expect(service.leave('e1', 'u9', now)).resolves.toMatchObject({
      myParticipation: null,
    });
  });
});

describe('EventsService.updateEvent', () => {
  const setup = (
    detail: EventDetail = aDetail(),
  ): {
    repository: MockProxy<EventRepository>;
    notifications: MockProxy<NotificationService>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.catalogRefsExist.mockResolvedValue({
      activity: true,
      locality: true,
    });
    // what the lock reads: by default the same event as the pre-read
    repository.updateEvent.mockImplementation(async (_id, decide) =>
      withAssigned(
        decide({
          status: detail.status,
          startsAt: detail.startsAt,
          endsAt: detail.endsAt,
          approvedCount: 2,
          offAppCount: 0,
          minParticipants: 3,
          maxParticipants: 6,
        }),
      ),
    );
    const notifications = mock<NotificationService>();
    return {
      repository,
      notifications,
      service: new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('who got a place by a change that frees none itself hears of it', async () => {
    const { repository, notifications, service } = setup();
    repository.updateEvent.mockResolvedValue({
      ok: true,
      data: {},
      assigned: ['u7'],
    });

    await service.updateEvent('e1', 'u1', { title: 'Deskovky' }, now);

    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'place-assigned',
      eventId: 'e1',
      participantId: 'u7',
    });
  });

  it('the organizer changes the event and gets the updated detail', async () => {
    const { repository, service } = setup();
    const changes = { title: 'Deskovky ve středu', maxParticipants: 8 };

    await service.updateEvent('e1', 'u1', changes, now);

    expect(repository.updateEvent).toHaveBeenCalledWith(
      'e1',
      expect.any(Function),
      expect.any(Date),
    );
    const decide = repository.updateEvent.mock.calls[0]![1];
    expect(
      decide({
        status: 'published',
        startsAt: aDetail().startsAt,
        endsAt: null,
        approvedCount: 2,
        offAppCount: 0,
        minParticipants: 3,
        maxParticipants: 6,
      }),
    ).toEqual({ ok: true, data: changes });
  });

  it('the practical facts change and clear like any field, and are nobody’s news (#543)', async () => {
    const { repository, notifications, service } = setup();
    const changes = {
      priceCzk: 150,
      level: 'advanced',
      whatToBring: null,
    } as const;

    await service.updateEvent('e1', 'u1', changes, now);

    const decide = repository.updateEvent.mock.calls[0]![1];
    expect(
      decide({
        status: 'published',
        startsAt: aDetail().startsAt,
        endsAt: null,
        approvedCount: 2,
        offAppCount: 0,
        minParticipants: 3,
        maxParticipants: 6,
      }),
    ).toEqual({ ok: true, data: changes });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('the e-mail for each sign-up: the organizer sees and changes it, another admin neither (#86)', async () => {
    const organizer = setup(groupEventDetail({ emailOnJoin: true }));
    expect(
      (await organizer.service.getEventDetail('e1', 'u1', now)).emailOnJoin,
    ).toBe(true);
    await organizer.service.updateEvent(
      'e1',
      'u1',
      { emailOnJoin: false },
      now,
    );
    const decideAsOrganizer =
      organizer.repository.updateEvent.mock.calls[0]![1];
    expect(
      decideAsOrganizer({
        status: 'published',
        startsAt: aDetail().startsAt,
        endsAt: null,
        approvedCount: 2,
        offAppCount: 0,
        minParticipants: 3,
        maxParticipants: 6,
      }),
    ).toEqual({ ok: true, data: { emailOnJoin: false } });

    const admin = setup(groupEventDetail({ emailOnJoin: true }));
    admin.repository.findGroupStanding.mockResolvedValue('admin');
    expect(
      (await admin.service.getEventDetail('e1', 'u9', now)).emailOnJoin,
    ).toBeNull();
    await admin.service.updateEvent(
      'e1',
      'u9',
      { title: 'Nově', emailOnJoin: false },
      now,
    );
    const decideAsAdmin = admin.repository.updateEvent.mock.calls[0]![1];
    expect(
      decideAsAdmin({
        status: 'published',
        startsAt: aDetail().startsAt,
        endsAt: null,
        approvedCount: 2,
        offAppCount: 0,
        minParticipants: 3,
        maxParticipants: 6,
      }),
    ).toEqual({ ok: true, data: { title: 'Nově' } });
  });

  it("any admin of the event's group changes it, not a regular member (B-055)", async () => {
    const admin = setup(groupEventDetail());
    admin.repository.findGroupStanding.mockResolvedValue('admin');
    await admin.service.updateEvent('e1', 'u9', { title: 'Nově' }, now);
    expect(admin.repository.updateEvent).toHaveBeenCalled();

    const member = setup(groupEventDetail());
    member.repository.findGroupStanding.mockResolvedValue('member');
    await expect(
      member.service.updateEvent('e1', 'u9', { title: 'Nově' }, now),
    ).rejects.toThrow(ForbiddenException);
    expect(member.repository.updateEvent).not.toHaveBeenCalled();
  });

  it('an edit that waited for the lock behind a cancel is 409, not written', async () => {
    const { repository, service } = setup();
    // the pre-read still saw it published; the cancel won the lock
    repository.updateEvent.mockImplementation(async (_id, decide) =>
      withAssigned(
        decide({
          status: 'cancelled',
          startsAt: aDetail().startsAt,
          endsAt: null,
          approvedCount: 2,
          offAppCount: 0,
          minParticipants: 3,
          maxParticipants: 6,
        }),
      ),
    );

    await expect(
      service.updateEvent('e1', 'u1', { title: 'Pozdě' }, now),
    ).rejects.toThrow(ConflictException);
  });

  it('anyone else gets 403 and nothing changes (B-028)', async () => {
    const { repository, service } = setup();

    await expect(
      service.updateEvent('e1', 'u9', { title: 'Cizí' }, now),
    ).rejects.toThrow(ForbiddenException);
    expect(repository.updateEvent).not.toHaveBeenCalled();
  });

  it('a started event is 400 (B-028)', async () => {
    const { repository, service } = setup(aDetail({ startsAt: now }));

    await expect(
      service.updateEvent('e1', 'u1', { title: 'Pozdě' }, now),
    ).rejects.toThrow(BadRequestException);
    expect(repository.updateEvent).not.toHaveBeenCalled();
  });

  it('the maximum below the approved participants is 400 with the count (B-028)', async () => {
    const { service } = setup();

    const error = (await service
      .updateEvent('e1', 'u1', { maxParticipants: 1, minParticipants: 1 }, now)
      .catch((e: unknown) => e)) as BadRequestException;

    expect(error).toBeInstanceOf(BadRequestException);
    expect(JSON.stringify(error.getResponse())).toContain(
      'Maximum nejde snížit pod počet přihlášených (2). Když se všichni nevejdou, napiš jim nebo někoho odeber ve správě akce.',
    );
  });

  it('a cancelled event is 409', async () => {
    const { service } = setup(aDetail({ status: 'cancelled' }));

    await expect(
      service.updateEvent('e1', 'u1', { title: 'x' }, now),
    ).rejects.toThrow(ConflictException);
  });

  it('a new start in the past, or an unknown locality, is 400', async () => {
    const past = setup();
    await expect(
      past.service.updateEvent('e1', 'u1', { startsAt: now }, now),
    ).rejects.toThrow(BadRequestException);

    const unknown = setup();
    unknown.repository.catalogRefsExist.mockResolvedValue({
      activity: true,
      locality: false,
    });
    await expect(
      unknown.service.updateEvent('e1', 'u1', { localityId: 'l-x' }, now),
    ).rejects.toThrow(BadRequestException);
    expect(unknown.repository.updateEvent).not.toHaveBeenCalled();
  });
});

const requests = [
  {
    id: 'u5',
    name: 'Jakub Král',
    nickname: 'Jakub',
    requestedAt: new Date('2026-10-22T10:00:00.000Z'),
    message: 'Hraju rád, přijdu včas.',
  },
];

describe('EventsService: the waitlist (PO-08, #547)', () => {
  const startsAt = new Date(now.getTime() + 86_400_000);
  const fullState = (overrides: Partial<JoinState> = {}): JoinState => ({
    eventStatus: 'published',
    startsAt,
    approvalMode: 'open',
    maxParticipants: 6,
    isOrganizer: false,
    isOutsideGroup: false,
    existingStatus: null,
    approvedCount: 6,
    offAppCount: 0,
    ...overrides,
  });

  const setup = (): {
    repository: MockProxy<EventRepository>;
    notifications: MockProxy<NotificationService>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(aDetail());
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.isAdmin.mockResolvedValue(false);
    repository.isOnWaitlist.mockResolvedValue(false);
    const notifications = mock<NotificationService>();
    return {
      repository,
      notifications,
      service: new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('the detail says whether the viewer waits; a visitor never does', async () => {
    const { repository, service } = setup();
    repository.isOnWaitlist.mockResolvedValue(true);

    await expect(
      service.getEventDetail('e1', 'u9', now),
    ).resolves.toMatchObject({ isOnWaitlist: true, myParticipation: null });
    expect(repository.isOnWaitlist).toHaveBeenCalledWith('e1', 'u9');

    repository.isOnWaitlist.mockClear();
    await expect(
      service.getEventDetail('e1', null, now),
    ).resolves.toMatchObject({ isOnWaitlist: false });
    expect(repository.isOnWaitlist).not.toHaveBeenCalled();
  });

  it('waiting on a full event: decided by the rules on the state read under the lock', async () => {
    const { repository, service } = setup();
    repository.joinWaitlist.mockImplementation(async (_e, _u, decide) =>
      decide(fullState()),
    );
    repository.isOnWaitlist.mockResolvedValue(true);

    await expect(service.joinWaitlist('e1', 'u9', now)).resolves.toMatchObject({
      isOnWaitlist: true,
    });
    expect(repository.joinWaitlist).toHaveBeenCalledWith(
      'e1',
      'u9',
      expect.any(Function),
    );
  });

  it('waiting takes no place: it is not a join, nobody is told', async () => {
    const { repository, notifications, service } = setup();
    repository.joinWaitlist.mockImplementation(async (_e, _u, decide) =>
      decide(fullState()),
    );

    await service.joinWaitlist('e1', 'u9', now);

    expect(repository.join).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it.each([
    [
      { approvedCount: 5 },
      'NOT_FULL',
      'Na akci je volné místo, přihlas se rovnou.',
    ],
    [
      { isOrganizer: true },
      'ORGANIZER_WAITLIST',
      'Na akci, kterou spravuješ, se na místo nečeká. Můžeš zvýšit maximum.',
    ],
    [
      { existingStatus: 'approved' as const },
      'ALREADY_JOINED',
      'Na akci už máš místo nebo žádost.',
    ],
    [
      { existingStatus: 'rejected' as const },
      'PARTICIPATION_REFUSED',
      'Na akci se už přihlásit nemůžeš.',
    ],
  ])('a refusal is 409 with its code: %j', async (state, code, message) => {
    const { repository, service } = setup();
    repository.joinWaitlist.mockImplementation(async (_e, _u, decide) =>
      decide(fullState(state)),
    );

    const error = await service.joinWaitlist('e1', 'u9', now).catch((e) => e);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toEqual({
      code,
      message,
    });
  });

  it('an admin of the group manages the event: refused like the organizer (review #550)', async () => {
    const { repository, service } = setup();
    repository.findEventDetail.mockResolvedValue(groupEventDetail());
    repository.findGroupStanding.mockResolvedValue('admin');
    repository.joinWaitlist.mockImplementation(async (_e, _u, decide) =>
      decide(fullState()),
    );

    const error = await service.joinWaitlist('e1', 'u9', now).catch((e) => e);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'ORGANIZER_WAITLIST',
    });
  });

  it('outside the group of a members-only event it is the 403 of joining', async () => {
    const { repository, service } = setup();
    repository.joinWaitlist.mockImplementation(async (_e, _u, decide) =>
      decide(fullState({ isOutsideGroup: true })),
    );

    await expect(service.joinWaitlist('e1', 'u9', now)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('an event gone meanwhile is 404', async () => {
    const { repository, service } = setup();
    repository.joinWaitlist.mockResolvedValue(null);

    await expect(service.joinWaitlist('e1', 'u9', now)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('leaving the waitlist deletes the entry and answers with the detail', async () => {
    const { repository, service } = setup();

    await expect(service.leaveWaitlist('e1', 'u9', now)).resolves.toMatchObject(
      { id: 'e1', isOnWaitlist: false },
    );
    expect(repository.leaveWaitlist).toHaveBeenCalledWith('e1', 'u9');
  });
});

describe('EventsService.getParticipants', () => {
  const setup = (
    detail: EventDetail = aDetail(),
  ): { repository: MockProxy<EventRepository>; service: EventsService } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.findPendingRequests.mockResolvedValue(requests);
    return {
      repository,
      service: new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('the organizer gets the approved participants and the waiting requests', async () => {
    const { service } = setup();

    await expect(service.getParticipants('e1', 'u1', now)).resolves.toEqual({
      participants,
      requests,
    });
  });

  it("any admin of the event's group gets them too, a regular member 403 (B-055)", async () => {
    const admin = setup(groupEventDetail());
    admin.repository.findGroupStanding.mockResolvedValue('admin');
    await expect(
      admin.service.getParticipants('e1', 'u9', now),
    ).resolves.toEqual({ participants, requests });

    const member = setup(groupEventDetail());
    member.repository.findGroupStanding.mockResolvedValue('member');
    await expect(
      member.service.getParticipants('e1', 'u9', now),
    ).rejects.toThrow(ForbiddenException);
    expect(member.repository.findPendingRequests).not.toHaveBeenCalled();
  });

  it('a cancelled event still shows who was coming', async () => {
    const { service } = setup(aDetail({ status: 'cancelled' }));

    await expect(service.getParticipants('e1', 'u1', now)).resolves.toEqual({
      participants,
      requests,
    });
  });

  it('anyone else gets 403, a participant too (#43)', async () => {
    const { repository, service } = setup();

    const error = (await service
      .getParticipants('e1', 'u2', now)
      .catch((e: unknown) => e)) as ForbiddenException;

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error.getResponse()).toMatchObject({ code: 'NOT_ORGANIZER' });
    // the requests (names of people asking, their messages) never leave for
    // someone else (#175)
    expect(repository.findPendingRequests).not.toHaveBeenCalled();
  });

  it('an event the user may not see is 404', async () => {
    const { service } = setup(aDetail({ status: 'hidden' }));

    await expect(service.getParticipants('e1', 'u1', now)).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('EventsService.getGroupEvents (B-055)', () => {
  const setup = (): {
    repository: MockProxy<EventRepository>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.findGroupEvents.mockImplementation(async ({ when }) => [
      { ...anEvent(when, 2), visibility: 'public' },
    ]);
    repository.findViewerParticipations.mockResolvedValue(new Map());
    repository.eventRatings.mockResolvedValue(new Map());
    repository.groupExists.mockResolvedValue(true);
    return {
      repository,
      service: new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('no such group is 404 like its page, not two empty lists (QA-A067)', async () => {
    const { repository, service } = setup();
    repository.groupExists.mockResolvedValue(false);

    await expect(service.getGroupEvents('nope', null, now)).rejects.toThrow(
      NotFoundException,
    );
    expect(repository.groupExists).toHaveBeenCalledWith('nope');
    expect(repository.findGroupEvents).not.toHaveBeenCalled();
  });

  it('loads the upcoming and the past section, with the limit', async () => {
    const { repository, service } = setup();
    repository.findGroupStanding.mockResolvedValue(null);

    const result = await service.getGroupEvents('g1', 'u9', now);

    expect(result.upcoming.map((event) => event.id)).toEqual(['upcoming']);
    expect(result.past.map((event) => event.id)).toEqual(['past']);
    for (const when of ['upcoming', 'past']) {
      expect(repository.findGroupEvents).toHaveBeenCalledWith({
        groupId: 'g1',
        when,
        includeMembersOnly: false,
        now,
        limit: GROUP_EVENTS_LIMIT,
      });
    }
  });

  it.each(['member', 'admin'] as const)(
    'an active %s gets the members-only events too',
    async (role) => {
      const { repository, service } = setup();
      repository.findGroupStanding.mockResolvedValue(role);

      await service.getGroupEvents('g1', 'u9', now);

      expect(repository.findGroupStanding).toHaveBeenCalledWith('g1', 'u9');
      expect(repository.findGroupEvents).toHaveBeenCalledWith(
        expect.objectContaining({ includeMembersOnly: true }),
      );
    },
  );

  it("adds the viewer's role to both sections in one query (QA-06)", async () => {
    const { repository, service } = setup();
    repository.findGroupStanding.mockResolvedValue('member');
    repository.findViewerParticipations.mockResolvedValue(
      new Map([['past', 'approved']]),
    );

    const result = await service.getGroupEvents('g1', 'u9', now);

    expect(repository.findViewerParticipations).toHaveBeenCalledTimes(1);
    expect(repository.findViewerParticipations).toHaveBeenCalledWith(
      ['upcoming', 'past'],
      'u9',
    );
    expect(result.upcoming[0]).toMatchObject({ viewerRole: null });
    expect(result.past[0]).toMatchObject({ viewerRole: 'approved' });
  });

  it('a past event carries its own rating with the count, an upcoming one none (#98)', async () => {
    const { repository, service } = setup();
    repository.eventRatings.mockResolvedValue(
      new Map([['past', { average: 4.8, count: 4 }]]),
    );

    const result = await service.getGroupEvents('g1', null, now);

    expect(repository.eventRatings).toHaveBeenCalledWith(['past']);
    expect(result.past[0]).toMatchObject({
      rating: { average: 4.8, count: 4 },
    });
    expect(result.upcoming[0]?.rating).toBeUndefined();
  });

  it('a user the group blocked gets none of its events (#63)', async () => {
    const { repository, service } = setup();
    repository.findGroupStanding.mockResolvedValue('blocked');

    await expect(service.getGroupEvents('g1', 'u9', now)).resolves.toEqual({
      upcoming: [],
      past: [],
      membersOnlyUpcoming: 0,
    });
    expect(repository.findGroupEvents).not.toHaveBeenCalled();
  });

  it('someone outside the group learns how many members-only events it has, a member not (QA-A469)', async () => {
    const outside = setup();
    outside.repository.findGroupStanding.mockResolvedValue(null);
    outside.repository.countMembersOnlyUpcoming.mockResolvedValue(3);
    await expect(
      outside.service.getGroupEvents('g1', 'u9', now),
    ).resolves.toMatchObject({ membersOnlyUpcoming: 3 });
    expect(outside.repository.countMembersOnlyUpcoming).toHaveBeenCalledWith(
      'g1',
      now,
    );

    const member = setup();
    member.repository.findGroupStanding.mockResolvedValue('member');
    await expect(
      member.service.getGroupEvents('g1', 'u9', now),
    ).resolves.toMatchObject({ membersOnlyUpcoming: 0 });
    expect(member.repository.countMembersOnlyUpcoming).not.toHaveBeenCalled();
  });

  it('a visitor does not, and no membership is looked up', async () => {
    const { repository, service } = setup();

    await service.getGroupEvents('g1', null, now);

    expect(repository.findViewerParticipations).not.toHaveBeenCalled();

    expect(repository.findGroupStanding).not.toHaveBeenCalled();
    expect(repository.findGroupEvents).toHaveBeenCalledWith(
      expect.objectContaining({ includeMembersOnly: false }),
    );
  });
});

describe('EventsService.getMyEvents', () => {
  it('asks the repository for the tab of the signed-in user, with the limit', async () => {
    const repository = mock<EventRepository>();
    const events = [
      {
        ...anEvent('e1', 2),
        status: 'published' as const,
        myParticipation: 'pending' as const,
        isOnWaitlist: false,
        pendingRequests: null,
        myEventStars: null,
        myRatingDeleted: false,
      },
    ];
    repository.findMyEvents.mockResolvedValue(events);

    await expect(
      new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ).getMyEvents('u1', 'attending', now),
    ).resolves.toEqual(events);
    expect(repository.findMyEvents).toHaveBeenCalledWith({
      tab: 'attending',
      userId: 'u1',
      now,
      limit: MY_EVENTS_LIMIT,
    });
  });
});

describe('EventsService „Příště“ (#548, PO-15)', () => {
  // the day after aDetail's event (24. 10.): it is over
  const later = new Date('2026-10-26T08:00:00.000Z');
  const nextStart = new Date('2026-11-07T16:00:00.000Z');
  const candidates = [
    {
      id: 'e-beh',
      title: 'Běh',
      startsAt: new Date('2026-11-01T16:00:00.000Z'),
      activityId: 'a-beh',
      organizerUserId: 'u1',
      groupId: null,
    },
    {
      id: 'e2',
      title: 'Deskovky znovu',
      startsAt: nextStart,
      activityId: 'a-deskove-hry',
      organizerUserId: 'u1',
      groupId: null,
    },
  ];

  describe('the detail', () => {
    const setup = (
      detail: EventDetail,
      participation: 'approved' | 'pending' | null,
    ): { repository: MockProxy<EventRepository>; service: EventsService } => {
      const repository = mock<EventRepository>();
      repository.findEventDetail.mockResolvedValue(detail);
      repository.findApprovedParticipants.mockResolvedValue(participants);
      repository.findParticipationStatus.mockResolvedValue(participation);
      repository.findGroupStanding.mockResolvedValue(null);
      repository.isAdmin.mockResolvedValue(false);
      repository.findNextEventCandidates.mockResolvedValue(candidates);
      return {
        repository,
        service: new EventsService(
          repository,
          mock<NotificationService>(),
          mock<EventPreviewCardService>(),
        ),
      };
    };

    it('who went to it gets the next date of its organizer, the same activity first, in one query', async () => {
      const { repository, service } = setup(aDetail(), 'approved');

      const result = await service.getEventDetail('e1', 'u9', later);

      expect(result.nextEvent).toEqual({
        id: 'e2',
        title: 'Deskovky znovu',
        startsAt: nextStart,
      });
      expect(repository.findNextEventCandidates).toHaveBeenCalledTimes(1);
      expect(repository.findNextEventCandidates).toHaveBeenCalledWith({
        sources: [
          {
            id: 'e1',
            activityId: 'a-deskove-hry',
            organizerId: 'u1',
            groupId: null,
          },
        ],
        viewerId: 'u9',
        now: later,
        limit: NEXT_EVENT_SCAN_LIMIT,
      });
    });

    it('a group event looks in its group', async () => {
      const { repository, service } = setup(groupEventDetail(), 'approved');

      const result = await service.getEventDetail('e1', 'u9', later);

      // the candidates above have no group
      expect(result.nextEvent).toBeNull();
      expect(
        repository.findNextEventCandidates.mock.calls[0][0].sources[0].groupId,
      ).toBe('g1');
    });

    it('none when nothing comes next', async () => {
      const { repository, service } = setup(aDetail(), 'approved');
      repository.findNextEventCandidates.mockResolvedValue([]);

      const result = await service.getEventDetail('e1', 'u9', later);

      expect(result.nextEvent).toBeNull();
    });

    it.each([
      ['an upcoming event', aDetail(), 'approved', 'u9', now],
      ['a waiting request', aDetail(), 'pending', 'u9', later],
      ['someone not in', aDetail(), null, 'u9', later],
      ['its organizer', aDetail(), 'approved', 'u1', later],
      [
        'a cancelled event',
        aDetail({ status: 'cancelled' }),
        'approved',
        'u9',
        later,
      ],
    ] as const)(
      'nothing and no query for %s',
      async (_, detail, mine, viewerId, at) => {
        const { repository, service } = setup(detail, mine);

        const result = await service.getEventDetail('e1', viewerId, at);

        expect(result.nextEvent).toBeNull();
        expect(repository.findNextEventCandidates).not.toHaveBeenCalled();
      },
    );

    it('nothing and no query for a visitor', async () => {
      const { repository, service } = setup(aDetail(), null);

      const result = await service.getEventDetail('e1', null, later);

      expect(result.nextEvent).toBeNull();
      expect(repository.findNextEventCandidates).not.toHaveBeenCalled();
    });
  });

  describe('Moje › Proběhlé', () => {
    const past = (id: string, overrides: Partial<MyEvent> = {}): MyEvent => ({
      ...anEvent(id, 4),
      status: 'published',
      myParticipation: 'approved',
      isOnWaitlist: false,
      pendingRequests: null,
      myEventStars: null,
      myRatingDeleted: false,
      ...overrides,
    });

    it('one query for every event I went to; the ones I ran or that were cancelled get none', async () => {
      const repository = mock<EventRepository>();
      repository.findMyEvents.mockResolvedValue([
        past('went'),
        past('ran', { organizer: { id: 'u9', name: 'Já', nickname: 'Já' } }),
        past('cancelled', { status: 'cancelled' }),
        past('ran-without-place', { myParticipation: null }),
      ]);
      repository.findNextEventCandidates.mockResolvedValue(candidates);

      const result = await new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ).getMyEvents('u9', 'past', later);

      expect(repository.findNextEventCandidates).toHaveBeenCalledTimes(1);
      expect(
        repository.findNextEventCandidates.mock.calls[0][0].sources.map(
          (source) => source.id,
        ),
      ).toEqual(['went']);
      expect(
        result.map((event) => [event.id, event.nextEvent?.id ?? null]),
      ).toEqual([
        ['went', 'e2'],
        ['ran', null],
        ['cancelled', null],
        ['ran-without-place', null],
      ]);
    });

    it('no query when I went to none of them', async () => {
      const repository = mock<EventRepository>();
      repository.findMyEvents.mockResolvedValue([
        past('ran', { organizer: { id: 'u9', name: 'Já', nickname: 'Já' } }),
      ]);

      const result = await new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ).getMyEvents('u9', 'past', later);

      expect(result[0].nextEvent).toBeNull();
      expect(repository.findNextEventCandidates).not.toHaveBeenCalled();
    });

    it('the other tabs ask for nothing', async () => {
      const repository = mock<EventRepository>();
      repository.findMyEvents.mockResolvedValue([past('upcoming')]);

      await new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ).getMyEvents('u9', 'attending', later);

      expect(repository.findNextEventCandidates).not.toHaveBeenCalled();
    });
  });
});

describe('EventsService.decideRequests (#53)', () => {
  const setup = (
    detail: EventDetail = aDetail({ approvalMode: 'approval' }),
  ): {
    repository: MockProxy<EventRepository>;
    notifications: MockProxy<NotificationService>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.findPendingRequests.mockResolvedValue([]);
    // what the lock reads: 2 approved of 6, the decided users waiting
    repository.decideRequests.mockImplementation(
      async (_id, userIds, _outcome, decide) =>
        decide({
          eventStatus: 'published',
          startsAt: detail.startsAt,
          maxParticipants: 6,
          approvedCount: 2,
          offAppCount: 0,
          requestStatuses: userIds.map(() => 'pending'),
        }),
    );
    const notifications = mock<NotificationService>();
    return {
      repository,
      notifications,
      service: new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('the organizer approves a request and gets the lists as they are now', async () => {
    const { repository, service } = setup();

    await expect(
      service.decideRequests('e1', 'u1', ['u5'], 'approve', now),
    ).resolves.toEqual({ participants, requests: [] });
    expect(repository.decideRequests).toHaveBeenCalledWith(
      'e1',
      ['u5'],
      'approved',
      expect.any(Function),
      now,
    );
  });

  it('rejecting writes „rejected“; a repeated id counts once', async () => {
    const { repository, service } = setup();

    await service.decideRequests('e1', 'u1', ['u5', 'u5'], 'reject', now);

    expect(repository.decideRequests).toHaveBeenCalledWith(
      'e1',
      ['u5'],
      'rejected',
      expect.any(Function),
      now,
    );
  });

  it('anyone else gets 403 and nothing is decided', async () => {
    const { repository, service } = setup();

    await expect(
      service.decideRequests('e1', 'u5', ['u5'], 'approve', now),
    ).rejects.toThrow(ForbiddenException);
    expect(repository.decideRequests).not.toHaveBeenCalled();
  });

  it('approving past the free places is 409 EVENT_FULL with a Czech message', async () => {
    const { repository, service } = setup();
    repository.decideRequests.mockImplementation(
      async (_id, userIds, _outcome, decide) =>
        decide({
          eventStatus: 'published',
          startsAt: aDetail().startsAt,
          maxParticipants: 6,
          approvedCount: 6,
          offAppCount: 0,
          requestStatuses: userIds.map(() => 'pending'),
        }),
    );

    const error = (await service
      .decideRequests('e1', 'u1', ['u5'], 'approve', now)
      .catch((e: unknown) => e)) as ConflictException;

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toEqual({
      code: 'EVENT_FULL',
      message: 'Akce je plná.',
    });
  });

  it('a bulk approval over the capacity says why and approves none (#60)', async () => {
    const { repository, notifications, service } = setup();
    repository.decideRequests.mockImplementation(
      async (_id, userIds, _outcome, decide) =>
        decide({
          eventStatus: 'published',
          startsAt: aDetail().startsAt,
          maxParticipants: 6,
          approvedCount: 4,
          offAppCount: 1,
          requestStatuses: userIds.map(() => 'pending'),
        }),
    );

    const error = (await service
      .decideRequests('e1', 'u1', ['u5', 'u6'], 'approve', now)
      .catch((e: unknown) => e)) as ConflictException;

    expect(error.getResponse()).toEqual({
      code: 'EVENT_FULL',
      message:
        'Tolik volných míst na akci není (volných: 1, vybraných žádostí: 2). Neschválila se žádná.',
    });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('removing a participant frees the place and tells them and the waitlist (#60)', async () => {
    const { repository, notifications, service } = setup();
    repository.removeParticipant.mockResolvedValue({
      ok: true,
      assigned: ['u7'],
    });

    await service.removeParticipant('e1', 'u1', 'u2', now);

    expect(repository.removeParticipant).toHaveBeenCalledWith(
      'e1',
      'u2',
      expect.any(Function),
      now,
    );
    expect(notifications.notify.mock.calls).toEqual([
      [{ type: 'participant-removed', eventId: 'e1', participantId: 'u2' }],
      // who waited longest has the place, the organizer hears of them as of anyone who joins
      [{ type: 'place-assigned', eventId: 'e1', participantId: 'u7' }],
      [{ type: 'participant-joined', eventId: 'e1', participantId: 'u7' }],
      [{ type: 'place-freed', eventId: 'e1' }],
    ]);
  });

  it('someone else removes nobody, and the organizer cannot be removed (#60)', async () => {
    const { repository, service } = setup();

    await expect(
      service.removeParticipant('e1', 'u5', 'u2', now),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.removeParticipant('e1', 'u1', 'u1', now),
    ).rejects.toThrow(ConflictException);
    expect(repository.removeParticipant).not.toHaveBeenCalled();
  });

  it('a refused removal says nothing to anybody (#60)', async () => {
    const { repository, notifications, service } = setup();
    repository.removeParticipant.mockResolvedValue({
      ok: false,
      refusal: 'NOT_APPROVED',
    });

    await expect(
      service.removeParticipant('e1', 'u1', 'u2', now),
    ).rejects.toThrow(ConflictException);
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('a request withdrawn meanwhile is 409 NOT_PENDING', async () => {
    const { repository, service } = setup();
    repository.decideRequests.mockImplementation(
      async (_id, _userIds, _outcome, decide) =>
        decide({
          eventStatus: 'published',
          startsAt: aDetail().startsAt,
          maxParticipants: 6,
          approvedCount: 2,
          offAppCount: 0,
          requestStatuses: ['withdrawn'],
        }),
    );

    const error = (await service
      .decideRequests('e1', 'u1', ['u5'], 'approve', now)
      .catch((e: unknown) => e)) as ConflictException;

    expect(error.getResponse()).toMatchObject({ code: 'NOT_PENDING' });
  });

  it('an event the user may not see is 404', async () => {
    const { repository, service } = setup(aDetail({ status: 'hidden' }));

    await expect(
      service.decideRequests('e1', 'u1', ['u5'], 'approve', now),
    ).rejects.toThrow(NotFoundException);
    expect(repository.decideRequests).not.toHaveBeenCalled();
  });

  it('an event gone before the lock is 404 in Czech, like the detail', async () => {
    const { repository, service } = setup();
    repository.decideRequests.mockResolvedValue(null);

    const error = (await service
      .decideRequests('e1', 'u1', ['u5'], 'approve', now)
      .catch((e: unknown) => e)) as NotFoundException;

    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.message).toBe('Akce neexistuje.');
  });
});

describe('EventsService notifications (#177)', () => {
  const startsAt = aDetail().startsAt;
  const joinState = (approvalMode: 'open' | 'approval'): JoinState => ({
    eventStatus: 'published',
    startsAt,
    approvalMode,
    maxParticipants: 6,
    isOrganizer: false,
    isOutsideGroup: false,
    existingStatus: null,
    approvedCount: 2,
    offAppCount: 0,
  });

  const setup = (
    detail: EventDetail = aDetail(),
  ): {
    repository: MockProxy<EventRepository>;
    notifications: MockProxy<NotificationService>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.findPendingRequests.mockResolvedValue([]);
    repository.catalogRefsExist.mockResolvedValue({
      activity: true,
      locality: true,
    });
    repository.cancelEvent.mockResolvedValue(true);
    repository.leave.mockResolvedValue({ ok: true, assigned: [] });
    repository.join.mockImplementation(async (_e, _u, _m, decide) =>
      decide(joinState('approval')),
    );
    repository.updateEvent.mockImplementation(async (_id, decide) =>
      withAssigned(
        decide({
          status: detail.status,
          startsAt: detail.startsAt,
          endsAt: detail.endsAt,
          approvedCount: 2,
          offAppCount: 0,
          minParticipants: 3,
          maxParticipants: 6,
        }),
      ),
    );
    repository.decideRequests.mockImplementation(
      async (_id, userIds, _outcome, decide) =>
        decide({
          eventStatus: 'published',
          startsAt,
          maxParticipants: 6,
          approvedCount: 2,
          offAppCount: 0,
          requestStatuses: userIds.map(() => 'pending'),
        }),
    );
    const notifications = mock<NotificationService>();
    return {
      repository,
      notifications,
      service: new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      ),
    };
  };

  describe('cancelling', () => {
    it('tells the participants once the cancel is written', async () => {
      const { notifications, service } = setup();

      await service.cancelEvent('e1', 'u1', 'Herna má zavřeno.', now);

      expect(notifications.notify).toHaveBeenCalledTimes(1);
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'event-cancelled',
        eventId: 'e1',
        byUserId: 'u1',
      });
    });

    it('says nothing when it lost the write to another cancel, or was refused', async () => {
      const lost = setup();
      lost.repository.cancelEvent.mockResolvedValue(false);
      lost.repository.findEventDetail
        .mockResolvedValueOnce(aDetail())
        .mockResolvedValue(aDetail({ status: 'cancelled' }));
      await expect(
        lost.service.cancelEvent('e1', 'u1', 'Druhý pokus', now),
      ).rejects.toThrow(ConflictException);

      const stranger = setup();
      await expect(
        stranger.service.cancelEvent('e1', 'u9', 'Nechci', now),
      ).rejects.toThrow(ForbiddenException);

      expect(lost.notifications.notify).not.toHaveBeenCalled();
      expect(stranger.notifications.notify).not.toHaveBeenCalled();
    });
  });

  describe('cancelling the events of a deleted account (B-080, #64)', () => {
    it('cancels every upcoming one with the reason and tells the participants like a cancel does', async () => {
      const { repository, notifications, service } = setup();
      repository.findUpcomingOrganized.mockResolvedValue([
        { id: 'e1', status: 'published' },
        { id: 'e2', status: 'published' },
      ]);

      await expect(
        service.cancelOrganizedEvents(
          'u1',
          'Účet organizátora byl smazán.',
          now,
        ),
      ).resolves.toEqual(['e1', 'e2']);

      expect(repository.findUpcomingOrganized).toHaveBeenCalledWith('u1', now);
      expect(repository.cancelEvent).toHaveBeenCalledWith(
        'e1',
        'Účet organizátora byl smazán.',
        now,
      );
      expect(notifications.notify.mock.calls).toEqual([
        [{ type: 'event-cancelled', eventId: 'e1' }],
        [{ type: 'event-cancelled', eventId: 'e2' }],
      ]);
    });

    it('cancels a deactivated one quietly and skips one cancelled meanwhile', async () => {
      const { repository, notifications, service } = setup();
      repository.findUpcomingOrganized.mockResolvedValue([
        { id: 'hidden', status: 'hidden' },
        { id: 'gone', status: 'published' },
      ]);
      repository.cancelHiddenEvent.mockResolvedValue(true);
      repository.cancelEvent.mockResolvedValue(false);

      await expect(
        service.cancelOrganizedEvents('u1', 'Důvod', now),
      ).resolves.toEqual(['hidden']);

      expect(repository.cancelHiddenEvent).toHaveBeenCalledWith(
        'hidden',
        'Důvod',
        now,
      );
      expect(notifications.notify).not.toHaveBeenCalled();
    });
  });

  describe('changing the event', () => {
    const changed = (overrides: Partial<EventDetail>): EventDetail =>
      aDetail(overrides);

    it('a new start tells the participants when it was and when it is', async () => {
      const { repository, notifications, service } = setup();
      const newStart = new Date('2026-10-25T16:00:00.000Z');
      repository.findEventDetail
        .mockResolvedValueOnce(aDetail())
        .mockResolvedValue(changed({ startsAt: newStart }));

      await service.updateEvent('e1', 'u1', { startsAt: newStart }, now);

      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: {
            from: { startsAt, endsAt: null },
            to: { startsAt: newStart, endsAt: null },
          },
          place: null,
          price: null,
        },
        byUserId: 'u1',
      });
    });

    it('a new address tells them where it was and where it is', async () => {
      const { repository, notifications, service } = setup();
      repository.findEventDetail
        .mockResolvedValueOnce(aDetail())
        .mockResolvedValue(changed({ address: 'Kavárna Louvre, Praha 1' }));

      await service.updateEvent(
        'e1',
        'u1',
        { address: 'Kavárna Louvre, Praha 1' },
        now,
      );

      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'event-changed',
        eventId: 'e1',
        change: {
          when: null,
          place: {
            from: 'Herna Karlín, Křižíkova 52, Praha 8',
            to: 'Kavárna Louvre, Praha 1',
          },
          price: null,
        },
        byUserId: 'u1',
      });
    });

    // #543: those signed up pay it; the level is who it suits, nobody's news
    it('a new price tells them the old one and the new one', async () => {
      const { repository, notifications, service } = setup();
      repository.findEventDetail
        .mockResolvedValueOnce(aDetail({ priceCzk: 0 }))
        .mockResolvedValue(changed({ priceCzk: 150 }));

      await service.updateEvent('e1', 'u1', { priceCzk: 150 }, now);

      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'event-changed',
        eventId: 'e1',
        change: { when: null, place: null, price: { from: 0, to: 150 } },
        byUserId: 'u1',
      });
    });

    it('a new level is nobody’s news', async () => {
      const { repository, notifications, service } = setup();
      repository.findEventDetail
        .mockResolvedValueOnce(aDetail({ level: 'all' }))
        .mockResolvedValue(changed({ level: 'advanced' }));

      await service.updateEvent('e1', 'u1', { level: 'advanced' }, now);

      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('a new title or a higher maximum is nobody’s news', async () => {
      const { repository, notifications, service } = setup();
      repository.findEventDetail
        .mockResolvedValueOnce(aDetail())
        .mockResolvedValue(changed({ title: 'Deskovky ve středu' }));

      await service.updateEvent(
        'e1',
        'u1',
        { title: 'Deskovky ve středu', maxParticipants: 8 },
        now,
      );

      expect(notifications.notify).not.toHaveBeenCalledWith(
        expect.objectContaining({ type: 'event-changed' }),
      );
    });

    // PO-08 (#547): except to whoever waits for a place
    it('a higher maximum, or none, tells the waitlist a place is free', async () => {
      for (const maxParticipants of [8, null]) {
        const { notifications, service } = setup();

        await service.updateEvent('e1', 'u1', { maxParticipants }, now);

        expect(notifications.notify).toHaveBeenCalledTimes(1);
        expect(notifications.notify).toHaveBeenCalledWith({
          type: 'place-freed',
          eventId: 'e1',
        });
      }
    });

    it('the same or a lower maximum frees nothing', async () => {
      for (const maxParticipants of [6, 4]) {
        const { notifications, service } = setup();

        await service.updateEvent('e1', 'u1', { maxParticipants }, now);

        expect(notifications.notify).not.toHaveBeenCalled();
      }
    });

    // #556: a person off the app who doesn't come leaves a place like a sign-off
    const withOffApp = (offAppCount: number): EventDetail =>
      aDetail({ capacity: { ...aDetail().capacity, offAppCount } });

    it('fewer people off the app tell the waitlist a place is free', async () => {
      for (const offAppCount of [1, 0]) {
        const { notifications, service } = setup(withOffApp(2));

        await service.updateEvent('e1', 'u1', { offAppCount }, now);

        expect(notifications.notify).toHaveBeenCalledTimes(1);
        expect(notifications.notify).toHaveBeenCalledWith({
          type: 'place-freed',
          eventId: 'e1',
        });
      }
    });

    it('the same or more people off the app free nothing', async () => {
      for (const offAppCount of [2, 3]) {
        const { notifications, service } = setup(withOffApp(2));

        await service.updateEvent('e1', 'u1', { offAppCount }, now);

        expect(notifications.notify).not.toHaveBeenCalled();
      }
    });

    it('a refused change says nothing', async () => {
      const { notifications, service } = setup(
        aDetail({ status: 'cancelled' }),
      );

      await expect(
        service.updateEvent('e1', 'u1', { title: 'Nový' }, now),
      ).rejects.toThrow(ConflictException);

      expect(notifications.notify).not.toHaveBeenCalled();
    });
  });

  describe('deciding requests', () => {
    it('approving tells the applicants once each', async () => {
      const { notifications, service } = setup();

      await service.decideRequests(
        'e1',
        'u1',
        ['u5', 'u6', 'u5'],
        'approve',
        now,
      );

      expect(notifications.notify).toHaveBeenCalledTimes(1);
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u5', 'u6'],
        outcome: 'approved',
      });
    });

    it('rejecting tells them it was rejected', async () => {
      const { notifications, service } = setup();

      await service.decideRequests('e1', 'u1', ['u5'], 'reject', now);

      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'request-decided',
        eventId: 'e1',
        userIds: ['u5'],
        outcome: 'rejected',
      });
    });

    it('a refused decision (a full event, someone else) says nothing', async () => {
      const full = setup();
      full.repository.decideRequests.mockResolvedValue({
        ok: false,
        refusal: 'EVENT_FULL',
      });
      await expect(
        full.service.decideRequests('e1', 'u1', ['u5'], 'approve', now),
      ).rejects.toThrow(ConflictException);

      const stranger = setup();
      await expect(
        stranger.service.decideRequests('e1', 'u5', ['u5'], 'approve', now),
      ).rejects.toThrow(ForbiddenException);

      expect(full.notifications.notify).not.toHaveBeenCalled();
      expect(stranger.notifications.notify).not.toHaveBeenCalled();
    });
  });

  describe('joining', () => {
    it('a request tells the organizer, with what the applicant wrote', async () => {
      const { notifications, service } = setup(
        aDetail({ approvalMode: 'approval' }),
      );

      await service.join('e1', 'u9', 'Hraju rád a pozvu kamaráda.', now);

      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'request-received',
        eventId: 'e1',
        applicantId: 'u9',
        message: 'Hraju rád a pozvu kamaráda.',
      });
    });

    it('joining at once tells the organizer of the new participant (#86)', async () => {
      const { repository, notifications, service } = setup();
      repository.join.mockImplementation(async (_e, _u, _m, decide) =>
        decide(joinState('open')),
      );

      await service.join('e1', 'u9', null, now);

      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'participant-joined',
        eventId: 'e1',
        participantId: 'u9',
      });
    });

    it('a refused request says nothing', async () => {
      const { repository, notifications, service } = setup();
      repository.join.mockResolvedValue({ ok: false, refusal: 'EVENT_FULL' });

      await expect(service.join('e1', 'u9', null, now)).rejects.toThrow(
        ConflictException,
      );

      expect(notifications.notify).not.toHaveBeenCalled();
    });
  });

  describe('leaving', () => {
    // the repository decides under its row lock with the status it reads there
    const leavingFrom = (
      repository: ReturnType<typeof setup>['repository'],
      existingStatus: 'approved' | 'pending',
    ): void => {
      repository.leave.mockImplementation((_eventId, _userId, decide) =>
        Promise.resolve(
          withAssigned(
            decide({
              startsAt: new Date(now.getTime() + 86_400_000),
              existingStatus,
            }),
          ),
        ),
      );
    };

    it('a participant leaving tells the organizer', async () => {
      const { repository, notifications, service } = setup();
      leavingFrom(repository, 'approved');

      await service.leave('e1', 'u9', now);

      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'participant-left',
        eventId: 'e1',
        participantId: 'u9',
      });
    });

    // PO-08 (#547): first come, first served – everyone waiting hears of it
    it('a participant leaving tells the waitlist a place is free', async () => {
      const { repository, notifications, service } = setup();
      leavingFrom(repository, 'approved');

      await service.leave('e1', 'u9', now);

      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'place-freed',
        eventId: 'e1',
      });
    });

    it('withdrawing a request tells nobody: it just leaves the list', async () => {
      const { repository, notifications, service } = setup();
      leavingFrom(repository, 'pending');

      await service.leave('e1', 'u9', now);

      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('a request approved just before leaving still tells the organizer', async () => {
      const { repository, notifications, service } = setup();
      // the detail read before the lock still says pending
      repository.findParticipationStatus.mockResolvedValue('pending');
      leavingFrom(repository, 'approved');

      await service.leave('e1', 'u9', now);

      expect(notifications.notify).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'participant-left' }),
      );
    });

    it('leaving when not in says nothing', async () => {
      const { repository, notifications, service } = setup();
      repository.leave.mockResolvedValue({ ok: false, refusal: 'NOT_JOINED' });

      await expect(service.leave('e1', 'u9', now)).rejects.toThrow(
        ConflictException,
      );

      expect(notifications.notify).not.toHaveBeenCalled();
    });
  });

  it('a mail that fails to go out never breaks what the user did', async () => {
    const warned = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(aDetail());
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.cancelEvent.mockResolvedValue(true);
    // the real service: the event and its audience load, the mail provider fails
    const notificationRepository = mock<NotificationRepository>();
    notificationRepository.findSaverIds.mockResolvedValue([]);
    notificationRepository.findEvent.mockResolvedValue({
      id: 'e1',
      title: 'Deskovky ve středu',
      startsAt: new Date('2026-11-11T17:00:00.000Z'),
      endsAt: null,
      address: 'Herna Karlín, Praha 8',
      cancelReason: 'Herna má zavřeno.',
      approvedCount: 2,
      offAppCount: 0,
      maxParticipants: 6,
      organizerId: 'u1',
      emailOnJoin: false,
    });
    notificationRepository.findAudience.mockResolvedValue([
      { id: 'u2', name: 'Jana', email: 'jana@example.com' },
      { id: 'u3', name: 'Tomáš', email: 'tomas@example.com' },
    ]);
    const email = mock<EmailService>();
    email.sendEmail.mockRejectedValue(new Error('smtp down'));
    const notifications = new NotificationService(
      notificationRepository,
      email,
      {
        frontendUrl: 'https://hobbyhub.example',
        backendUrl: 'https://hobbyhub.example',
        betterAuthSecret: 'test-secret',
      } as Config,
      mock<PersonNameService>(),
      new BackgroundWork(),
    );
    const service = new EventsService(
      repository,
      notifications,
      mock<EventPreviewCardService>(),
    );

    await expect(
      service.cancelEvent('e1', 'u1', 'Herna má zavřeno.', now),
    ).resolves.toMatchObject({ id: 'e1' });
    // let the mails go out, and fail, after the response
    for (let i = 0; i < 10 && email.sendEmail.mock.calls.length < 2; i++)
      await new Promise((resolve) => setImmediate(resolve));
    // one failed mail doesn't stop the next; each failure is logged, not thrown
    expect(email.sendEmail.mock.calls.map(([to]) => to)).toEqual([
      'jana@example.com',
      'tomas@example.com',
    ]);
    await new Promise((resolve) => setImmediate(resolve));
    expect(warned).toHaveBeenCalledTimes(2);
    warned.mockRestore();
  });
});

describe('EventsService messages to the participants (#176)', () => {
  // 00:30 on 8 Nov in Prague, still 7 Nov in UTC: the day began at 23:00 UTC
  const later = new Date('2026-11-07T23:30:00.000Z');
  const pragueMidnight = new Date('2026-11-07T23:00:00.000Z');
  const message = {
    id: 'm1',
    subject: 'Hrajeme v malé herně',
    body: 'Sraz v 17:50 u vchodu.',
    createdAt: later,
    sender: { id: 'u1', name: 'Petra', nickname: 'Petra' },
  };
  const input = { subject: message.subject, body: message.body };
  const groupEvent = (overrides: Partial<EventDetail> = {}): EventDetail =>
    aDetail({ group: { id: 'g1', name: 'Deskovkáři Karlín' }, ...overrides });

  const setup = (
    detail: EventDetail | null = aDetail(),
  ): {
    repository: MockProxy<EventRepository>;
    notifications: MockProxy<NotificationService>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.findGroupStanding.mockResolvedValue(null);
    repository.findMessages.mockResolvedValue([message]);
    repository.countMessages.mockResolvedValue(1);
    repository.countMessagesSince.mockResolvedValue(0);
    const notifications = mock<NotificationService>();
    return {
      repository,
      notifications,
      service: new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      ),
    };
  };

  const errorOf = (promise: Promise<unknown>): Promise<unknown> =>
    promise.catch((e: unknown) => e);

  describe('getMessages: who reads them, as who sees „Kdo jde“ (#174)', () => {
    it('the organizer, with what is left of today counted from Prague midnight', async () => {
      const { repository, service } = setup();
      repository.countMessagesSince.mockResolvedValue(3);

      await expect(service.getMessages('e1', 'u1', later)).resolves.toEqual({
        messages: [message],
        total: 1,
        remainingToday: 7,
      });
      expect(repository.findMessages).toHaveBeenCalledWith('e1', 50);
      expect(repository.countMessagesSince).toHaveBeenCalledWith(
        'e1',
        pragueMidnight,
      );
    });

    it('an approved participant, without a count to send', async () => {
      const { repository, service } = setup();
      repository.findParticipationStatus.mockResolvedValue('approved');

      await expect(service.getMessages('e1', 'u2', later)).resolves.toEqual({
        messages: [message],
        total: 1,
        remainingToday: null,
      });
      expect(repository.countMessagesSince).not.toHaveBeenCalled();
    });

    it("a group's member or admin, also without a count to send", async () => {
      const { repository, service } = setup(groupEvent());
      repository.findGroupStanding.mockResolvedValue('admin');

      await expect(service.getMessages('e1', 'u7', later)).resolves.toEqual(
        expect.objectContaining({ remainingToday: null }),
      );
    });

    it("at a cancelled event they stay readable, but the organizer can't send more", async () => {
      const { service } = setup(aDetail({ status: 'cancelled' }));

      await expect(service.getMessages('e1', 'u1', later)).resolves.toEqual({
        messages: [message],
        total: 1,
        remainingToday: null,
      });
    });

    it.each([null, 'pending', 'rejected', 'removed', 'withdrawn'] as const)(
      'someone with participation %s gets 403 NOT_PARTICIPANT',
      async (status) => {
        const { repository, service } = setup();
        repository.findParticipationStatus.mockResolvedValue(status);

        const error = await errorOf(service.getMessages('e1', 'u9', later));
        expect(error).toBeInstanceOf(ForbiddenException);
        expect((error as ForbiddenException).getResponse()).toMatchObject({
          code: 'NOT_PARTICIPANT',
        });
        expect(repository.findMessages).not.toHaveBeenCalled();
      },
    );

    it('a members-only event outside the group is 403 MEMBERS_ONLY, an unknown one 404', async () => {
      const outside = setup(groupEvent({ visibility: 'members' }));
      const error = await errorOf(
        outside.service.getMessages('e1', 'u9', later),
      );
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: 'MEMBERS_ONLY',
      });

      const unknown = setup(null);
      await expect(
        unknown.service.getMessages('nope', 'u1', later),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('sendMessage: only the organizer', () => {
    it('writes it, with the limit counted from Prague midnight, then e-mails the participants', async () => {
      const { repository, notifications, service } = setup();
      repository.createMessage.mockResolvedValue({ ok: true, message });

      await expect(
        service.sendMessage('e1', 'u1', input, later),
      ).resolves.toEqual(message);
      expect(repository.createMessage).toHaveBeenCalledWith(
        'e1',
        'u1',
        input,
        pragueMidnight,
        expect.any(Function),
      );
      expect(notifications.notify).toHaveBeenCalledWith({
        type: 'event-message',
        eventId: 'e1',
        messageId: 'm1',
      });
    });

    it.each([
      ['an approved participant', 'approved', null],
      ['a stranger', null, null],
      ["the group's admin who manages the event", null, 'admin'],
    ] as const)(
      '%s gets 403 NOT_ORGANIZER and nothing is written',
      async (_who, participation, groupRole) => {
        const { repository, notifications, service } = setup(groupEvent());
        repository.findParticipationStatus.mockResolvedValue(participation);
        repository.findGroupStanding.mockResolvedValue(groupRole);

        const error = await errorOf(
          service.sendMessage('e1', 'u9', input, later),
        );
        expect(error).toBeInstanceOf(ForbiddenException);
        expect((error as ForbiddenException).getResponse()).toMatchObject({
          code: 'NOT_ORGANIZER',
        });
        expect(repository.createMessage).not.toHaveBeenCalled();
        expect(notifications.notify).not.toHaveBeenCalled();
      },
    );

    it('a cancelled event is 409 EVENT_CANCELLED before anything is written', async () => {
      const { repository, service } = setup(aDetail({ status: 'cancelled' }));

      const error = await errorOf(
        service.sendMessage('e1', 'u1', input, later),
      );
      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getResponse()).toMatchObject({
        code: 'EVENT_CANCELLED',
      });
      expect(repository.createMessage).not.toHaveBeenCalled();
    });

    it('the eleventh of the day is 429 MESSAGE_LIMIT and no e-mail goes out', async () => {
      const { repository, notifications, service } = setup();
      repository.createMessage.mockImplementation(
        async (_e, _u, _i, _since, decide) => {
          const decision = decide({ eventStatus: 'published', sentToday: 10 });
          if (!decision.ok) return decision;
          return { ok: true, message };
        },
      );

      const error = await errorOf(
        service.sendMessage('e1', 'u1', input, later),
      );
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(429);
      expect((error as HttpException).getResponse()).toMatchObject({
        code: 'MESSAGE_LIMIT',
        message: 'Dnes už k akci další zprávu poslat nemůžeš. Zkus to zítra.',
      });
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('the tenth of the day still goes', async () => {
      const { repository, service } = setup();
      repository.createMessage.mockImplementation(
        async (_e, _u, _i, _since, decide) => {
          const decision = decide({ eventStatus: 'published', sentToday: 9 });
          if (!decision.ok) return decision;
          return { ok: true, message };
        },
      );

      await expect(
        service.sendMessage('e1', 'u1', input, later),
      ).resolves.toEqual(message);
    });

    it('cancelled under the lock in the meantime is 409 EVENT_CANCELLED', async () => {
      const { repository, notifications, service } = setup();
      repository.createMessage.mockImplementation(
        async (_e, _u, _i, _since, decide) => {
          const decision = decide({ eventStatus: 'cancelled', sentToday: 0 });
          if (!decision.ok) return decision;
          return { ok: true, message };
        },
      );

      await expect(
        service.sendMessage('e1', 'u1', input, later),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('a failing e-mail does not break sending: the message is written and answered first', async () => {
      const warned = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      const { repository } = setup();
      repository.createMessage.mockResolvedValue({ ok: true, message });
      // the real service: the message and its recipients load, the mail provider fails
      const notificationRepository = mock<NotificationRepository>();
      notificationRepository.findEventMessage.mockResolvedValue({
        id: 'm1',
        subject: message.subject,
        body: message.body,
        senderId: 'u1',
        event: { id: 'e1', title: 'Akce e1' },
      });
      notificationRepository.findApprovedParticipants.mockResolvedValue([
        { id: 'u2', name: 'Jana', email: 'jana@example.com' },
        { id: 'u3', name: 'Tomáš', email: 'tomas@example.com' },
      ]);
      const email = mock<EmailService>();
      email.sendEmail.mockRejectedValue(new Error('smtp down'));
      const service = new EventsService(
        repository,
        new NotificationService(
          notificationRepository,
          email,
          {
            frontendUrl: 'https://hobbyhub.example',
            backendUrl: 'https://hobbyhub.example',
            betterAuthSecret: 'test-secret',
          } as Config,
          mock<PersonNameService>(),
          new BackgroundWork(),
        ),
        mock<EventPreviewCardService>(),
      );

      await expect(
        service.sendMessage('e1', 'u1', input, later),
      ).resolves.toEqual(message);
      // nothing was sent before the answer; the mails go out (and fail) afterwards
      expect(email.sendEmail).not.toHaveBeenCalled();
      for (let i = 0; i < 10 && email.sendEmail.mock.calls.length < 2; i++)
        await new Promise((resolve) => setImmediate(resolve));
      expect(email.sendEmail.mock.calls.map(([to]) => to)).toEqual([
        'jana@example.com',
        'tomas@example.com',
      ]);
      await new Promise((resolve) => setImmediate(resolve));
      expect(warned).toHaveBeenCalledTimes(2);
      warned.mockRestore();
    });
  });
});

describe('EventsService.setEventImage (#77)', () => {
  // a real 4×4 PNG: the service resizes it with sharp
  let PNG: Uint8Array;
  beforeAll(async () => {
    PNG = new Uint8Array(
      await sharp({
        create: { width: 4, height: 4, channels: 3, background: '#ff0000' },
      })
        .png()
        .toBuffer(),
    );
  });

  const setup = (
    detail: EventDetail = aDetail(),
  ): {
    repository: MockProxy<EventRepository>;
    notifications: MockProxy<NotificationService>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.findParticipationStatus.mockResolvedValue(null);
    // what the lock reads: by default the same event as the pre-read
    repository.replaceImage.mockImplementation(async (_id, _image, refuse) => {
      const refusal = refuse({
        status: detail.status,
        startsAt: detail.startsAt,
      });
      return refusal ? { ok: false, refusal } : { ok: true };
    });
    const notifications = mock<NotificationService>();
    return {
      repository,
      notifications,
      service: new EventsService(
        repository,
        notifications,
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('the organizer uploads a PNG: it is stored as WebP with a small variant, nobody is told', async () => {
    const { repository, notifications, service } = setup();

    await service.setEventImage('e1', 'u1', PNG, now);

    expect(repository.replaceImage).toHaveBeenCalledWith(
      'e1',
      {
        contentType: 'image/webp',
        data: expect.any(Uint8Array),
        small: expect.any(Uint8Array),
      },
      expect.any(Function),
    );
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('null removes the image, and the activity photo shows again', async () => {
    const { repository, service } = setup();

    await service.setEventImage('e1', 'u1', null, now);

    expect(repository.replaceImage).toHaveBeenCalledWith(
      'e1',
      null,
      expect.any(Function),
    );
  });

  it('anyone but the organizer gets 403 and nothing is stored', async () => {
    const { repository, service } = setup();

    const error = (await service
      .setEventImage('e1', 'u9', PNG, now)
      .catch((e: unknown) => e)) as ForbiddenException;

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error.getResponse()).toMatchObject({ code: 'NOT_ORGANIZER' });
    expect(repository.replaceImage).not.toHaveBeenCalled();
  });

  it('removing is the organizer’s too', async () => {
    const { repository, service } = setup();

    await expect(service.setEventImage('e1', 'u9', null, now)).rejects.toThrow(
      ForbiddenException,
    );
    expect(repository.replaceImage).not.toHaveBeenCalled();
  });

  it("any admin of the event's group may, not a regular member (B-055)", async () => {
    const admin = setup(groupEventDetail());
    admin.repository.findGroupStanding.mockResolvedValue('admin');
    await admin.service.setEventImage('e1', 'u9', PNG, now);
    expect(admin.repository.replaceImage).toHaveBeenCalled();

    const member = setup(groupEventDetail());
    member.repository.findGroupStanding.mockResolvedValue('member');
    await expect(
      member.service.setEventImage('e1', 'u9', PNG, now),
    ).rejects.toThrow(ForbiddenException);
    expect(member.repository.replaceImage).not.toHaveBeenCalled();
  });

  it('a file that is not JPEG, PNG or WebP is 400 with a Czech reason', async () => {
    const { repository, service } = setup();
    const svg = new TextEncoder().encode('<svg><script/></svg>');

    const error = (await service
      .setEventImage('e1', 'u1', svg, now)
      .catch((e: unknown) => e)) as BadRequestException;

    expect(error).toBeInstanceOf(BadRequestException);
    expect(JSON.stringify(error.getResponse())).toContain(
      'Nahraj obrázek ve formátu JPEG, PNG nebo WebP.',
    );
    expect(repository.replaceImage).not.toHaveBeenCalled();
  });

  it('no file is 400 „Vyber obrázek.“', async () => {
    const { service } = setup();

    await expect(
      service.setEventImage('e1', 'u1', new Uint8Array(), now),
    ).rejects.toThrow(BadRequestException);
  });

  it('a started event is 400 and a cancelled one 409, as an edit', async () => {
    const started = setup(aDetail({ startsAt: now }));
    await expect(
      started.service.setEventImage('e1', 'u1', PNG, now),
    ).rejects.toThrow(BadRequestException);
    expect(started.repository.replaceImage).not.toHaveBeenCalled();

    const cancelled = setup(aDetail({ status: 'cancelled' }));
    await expect(
      cancelled.service.setEventImage('e1', 'u1', PNG, now),
    ).rejects.toThrow(ConflictException);
  });

  it('an upload that waited for the lock behind a cancel is 409', async () => {
    const { repository, service } = setup();
    repository.replaceImage.mockImplementation(async (_id, _image, refuse) => {
      const refusal = refuse({
        status: 'cancelled',
        startsAt: aDetail().startsAt,
      });
      return refusal ? { ok: false, refusal } : { ok: true };
    });

    await expect(service.setEventImage('e1', 'u1', PNG, now)).rejects.toThrow(
      ConflictException,
    );
  });

  it('a members-only event of a group the user is not in is 403 first', async () => {
    const { repository, service } = setup(
      aDetail({ visibility: 'members', group: { id: 'g1', name: 'Skupina' } }),
    );

    await expect(service.setEventImage('e1', 'u9', PNG, now)).rejects.toThrow(
      ForbiddenException,
    );
    expect(repository.replaceImage).not.toHaveBeenCalled();
  });
});

// #308: the superadmin (u-admin) sees every event, edits it as its organizer
// would and may deactivate it; the organizer is u1, u9 anybody else
describe('EventsService and the superadmin (#308)', () => {
  const setup = (
    detail: EventDetail = aDetail(),
  ): {
    repository: MockProxy<EventRepository>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findApprovedParticipants.mockResolvedValue(participants);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.findGroupStanding.mockResolvedValue(null);
    repository.isAdmin.mockImplementation(async (id) => id === 'u-admin');
    repository.catalogRefsExist.mockResolvedValue({
      activity: true,
      locality: true,
    });
    repository.updateEvent.mockImplementation(async (_id, decide) =>
      withAssigned(
        decide({
          status: detail.status,
          startsAt: detail.startsAt,
          endsAt: detail.endsAt,
          approvedCount: 2,
          offAppCount: 0,
          minParticipants: 3,
          maxParticipants: 6,
        }),
      ),
    );
    repository.replaceImage.mockImplementation(async (_id, _image, refuse) => {
      const refusal = refuse({
        status: detail.status,
        startsAt: detail.startsAt,
      });
      return refusal ? { ok: false, refusal } : { ok: true };
    });
    return {
      repository,
      service: new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ),
    };
  };

  describe('the detail', () => {
    it('the superadmin sees a deactivated event, may restore and edit it, not manage it', async () => {
      const { repository, service } = setup(aDetail({ status: 'hidden' }));
      repository.findHideReason.mockResolvedValue('Podvodná akce.');

      await expect(
        service.getEventDetail('e1', 'u-admin', now),
      ).resolves.toMatchObject({
        status: 'hidden',
        canModerate: true,
        canEdit: true,
        canManage: false,
        // review #380: the banner says why
        hiddenReason: 'Podvodná akce.',
      });
      expect(repository.findHideReason).toHaveBeenCalledWith('e1');
    });

    it('the superadmin learns its group is deactivated too, so only the group brings it back (review #706)', async () => {
      const { repository, service } = setup(
        aDetail({ status: 'hidden', group: { id: 'g1', name: 'Běžci' } }),
      );
      repository.findGroupForEvent.mockResolvedValue({
        activityId: 'a1',
        status: 'hidden',
        role: null,
      });

      await expect(
        service.getEventDetail('e1', 'u-admin', now),
      ).resolves.toMatchObject({ canModerate: true, hiddenWithGroup: true });
      expect(repository.findGroupForEvent).toHaveBeenCalledWith(
        'g1',
        'u-admin',
      );
    });

    it('a deactivated event of an active group is restored alone', async () => {
      const { repository, service } = setup(
        aDetail({ status: 'hidden', group: { id: 'g1', name: 'Běžci' } }),
      );
      repository.findGroupForEvent.mockResolvedValue({
        activityId: 'a1',
        status: 'active',
        role: null,
      });

      await expect(
        service.getEventDetail('e1', 'u-admin', now),
      ).resolves.toMatchObject({ hiddenWithGroup: false });
    });

    it('nobody gets a reason for a published event, and only the superadmin asks', async () => {
      const { repository, service } = setup();

      await expect(
        service.getEventDetail('e1', 'u-admin', now),
      ).resolves.toMatchObject({ hiddenReason: null });
      await expect(
        service.getEventDetail('e1', 'u1', now),
      ).resolves.toMatchObject({ hiddenReason: null });
      expect(repository.findHideReason).not.toHaveBeenCalled();
    });

    it.each([
      ['its organizer', 'u1'],
      ['anybody else', 'u9'],
      ['a visitor', null],
    ])('a deactivated event is 404 for %s', async (_who, viewerId) => {
      const { service } = setup(aDetail({ status: 'hidden' }));

      await expect(service.getEventDetail('e1', viewerId, now)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('the superadmin sees a members-only event outside its group too', async () => {
      const { service } = setup(
        aDetail({
          visibility: 'members',
          group: { id: 'g1', name: 'Deskovkáři Karlín' },
        }),
      );

      await expect(
        service.getEventDetail('e1', 'u-admin', now),
      ).resolves.toMatchObject({ id: 'e1', canModerate: true });
    });

    it('only the superadmin gets canModerate; the organizer canEdit as before', async () => {
      const { service } = setup();

      await expect(
        service.getEventDetail('e1', 'u1', now),
      ).resolves.toMatchObject({
        canManage: true,
        canEdit: true,
        canModerate: false,
      });
      await expect(
        service.getEventDetail('e1', 'u9', now),
      ).resolves.toMatchObject({
        canManage: false,
        canEdit: false,
        canModerate: false,
      });
    });

    it('asks nobody about the role of a visitor', async () => {
      const { repository, service } = setup();

      await service.getEventDetail('e1', null, now);

      expect(repository.isAdmin).not.toHaveBeenCalled();
    });
  });

  describe('editing', () => {
    it('the superadmin edits the event like its organizer', async () => {
      const { repository, service } = setup();

      await service.updateEvent('e1', 'u-admin', { title: 'Opraveno' }, now);

      expect(repository.updateEvent).toHaveBeenCalledWith(
        'e1',
        expect.any(Function),
        expect.any(Date),
      );
    });

    it('anybody else still gets 403 NOT_ORGANIZER', async () => {
      const { repository, service } = setup();

      const error = (await service
        .updateEvent('e1', 'u9', { title: 'Cizí' }, now)
        .catch((e: unknown) => e)) as ForbiddenException;

      expect(error).toBeInstanceOf(ForbiddenException);
      expect(error.getResponse()).toMatchObject({ code: 'NOT_ORGANIZER' });
      expect(repository.updateEvent).not.toHaveBeenCalled();
    });

    it('by the same rules: not a started event', async () => {
      const { repository, service } = setup(
        aDetail({ startsAt: new Date('2026-10-23T07:00:00.000Z') }),
      );

      await expect(
        service.updateEvent('e1', 'u-admin', { title: 'Pozdě' }, now),
      ).rejects.toThrow(BadRequestException);
      expect(repository.updateEvent).not.toHaveBeenCalled();
    });

    it('not a cancelled event', async () => {
      const { service } = setup(aDetail({ status: 'cancelled' }));

      await expect(
        service.updateEvent('e1', 'u-admin', { title: 'Pozdě' }, now),
      ).rejects.toThrow(ConflictException);
    });

    it('not a deactivated event: 409 EVENT_HIDDEN, restore it first', async () => {
      const { repository, service } = setup(aDetail({ status: 'hidden' }));

      const error = (await service
        .updateEvent('e1', 'u-admin', { title: 'Skrytá' }, now)
        .catch((e: unknown) => e)) as ConflictException;

      expect(error).toBeInstanceOf(ConflictException);
      expect(error.getResponse()).toMatchObject({ code: 'EVENT_HIDDEN' });
      expect(repository.updateEvent).not.toHaveBeenCalled();
    });

    it("the superadmin changes the event's image as part of editing", async () => {
      const { repository, service } = setup();

      await service.setEventImage('e1', 'u-admin', null, now);

      expect(repository.replaceImage).toHaveBeenCalledWith(
        'e1',
        null,
        expect.any(Function),
      );
    });
  });

  describe('what the superadmin does not get', () => {
    it('cancelling stays with the organizer', async () => {
      const { repository, service } = setup();

      await expect(
        service.cancelEvent('e1', 'u-admin', 'Důvod', now),
      ).rejects.toThrow(ForbiddenException);
      expect(repository.cancelEvent).not.toHaveBeenCalled();
    });

    it('joining a deactivated event is 404, as for anybody', async () => {
      const { repository, service } = setup(aDetail({ status: 'hidden' }));

      await expect(service.join('e1', 'u-admin', null, now)).rejects.toThrow(
        NotFoundException,
      );
      expect(repository.join).not.toHaveBeenCalled();
    });

    it('seeing a members-only event lets the superadmin into it no more than anyone', async () => {
      const { repository, service } = setup(
        aDetail({
          visibility: 'members',
          group: { id: 'g1', name: 'Deskovkáři Karlín' },
        }),
      );

      await expect(service.join('e1', 'u-admin', null, now)).rejects.toThrow(
        ForbiddenException,
      );
      expect(repository.join).not.toHaveBeenCalled();
    });

    it('the messages of a deactivated event are 404 for the superadmin too', async () => {
      const { service } = setup(aDetail({ status: 'hidden' }));

      await expect(service.getMessages('e1', 'u-admin', now)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});

describe('EventsService.withViewerRoles (QA-06)', () => {
  const setup = (): {
    repository: MockProxy<EventRepository>;
    service: EventsService;
  } => {
    const repository = mock<EventRepository>();
    return {
      repository,
      service: new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('a visitor: the events as they are, nothing looked up', async () => {
    const { repository, service } = setup();
    const events = [anEvent('e1', 1)];

    await expect(service.withViewerRoles(events, null)).resolves.toBe(events);
    expect(repository.findViewerParticipations).not.toHaveBeenCalled();
  });

  it('no events: nothing looked up', async () => {
    const { repository, service } = setup();

    await expect(service.withViewerRoles([], 'u9')).resolves.toEqual([]);
    expect(repository.findViewerParticipations).not.toHaveBeenCalled();
  });

  it('organizer from the event, places and requests from one query', async () => {
    const { repository, service } = setup();
    repository.findViewerParticipations.mockResolvedValue(
      new Map([
        ['e2', 'approved'],
        ['e3', 'pending'],
      ]),
    );
    const events = [
      {
        ...anEvent('e1', 1),
        organizer: { id: 'u9', name: 'Já', nickname: 'Já' },
      },
      anEvent('e2', 1),
      anEvent('e3', 1),
      anEvent('e4', 1),
    ];

    const result = await service.withViewerRoles(events, 'u9');

    expect(result.map((event) => event.viewerRole)).toEqual([
      'organizer',
      'approved',
      'pending',
      null,
    ]);
    expect(repository.findViewerParticipations).toHaveBeenCalledTimes(1);
    expect(repository.findViewerParticipations).toHaveBeenCalledWith(
      ['e1', 'e2', 'e3', 'e4'],
      'u9',
    );
  });
});

describe('EventsService: saved events (PO-07, #546)', () => {
  const setup = (
    detail: EventDetail = aDetail(),
  ): { repository: MockProxy<EventRepository>; service: EventsService } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.findGroupStanding.mockResolvedValue(null);
    repository.isAdmin.mockResolvedValue(false);
    repository.isEventSaved.mockResolvedValue(false);
    return {
      repository,
      service: new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('the detail says whether the viewer saved the event', async () => {
    const { repository, service } = setup();
    repository.isEventSaved.mockResolvedValue(true);

    await expect(
      service.getEventDetail('e1', 'u9', now),
    ).resolves.toMatchObject({ saved: true });
    expect(repository.isEventSaved).toHaveBeenCalledWith('e1', 'u9');
  });

  it('a visitor has nothing saved and nothing is looked up', async () => {
    const { repository, service } = setup();

    await expect(
      service.getEventDetail('e1', null, now),
    ).resolves.toMatchObject({ saved: false });
    expect(repository.isEventSaved).not.toHaveBeenCalled();
  });

  it('saves a visible upcoming event and returns the detail; no place is taken', async () => {
    const { repository, service } = setup();
    repository.isEventSaved.mockResolvedValue(true);

    const result = await service.saveEvent('e1', 'u9', now);

    expect(repository.saveEvent).toHaveBeenCalledWith('e1', 'u9');
    expect(result.saved).toBe(true);
    expect(result.myParticipation).toBeNull();
    expect(result.capacity.approvedCount).toBe(2);
    expect(repository.join).not.toHaveBeenCalled();
  });

  it('a members-only event outside the group is 403 MEMBERS_ONLY and is not saved', async () => {
    const { repository, service } = setup(
      groupEventDetail({ visibility: 'members' }),
    );

    await expect(service.saveEvent('e1', 'u9', now)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(repository.saveEvent).not.toHaveBeenCalled();
  });

  it('a member of the group may save a members-only event', async () => {
    const { repository, service } = setup(
      groupEventDetail({ visibility: 'members' }),
    );
    repository.findGroupStanding.mockResolvedValue('member');

    await service.saveEvent('e1', 'u9', now);

    expect(repository.saveEvent).toHaveBeenCalledWith('e1', 'u9');
  });

  it('a deactivated event is 404, for the superadmin too: seeing it grants nothing', async () => {
    const { repository, service } = setup(aDetail({ status: 'hidden' }));
    repository.isAdmin.mockResolvedValue(true);

    await expect(service.saveEvent('e1', 'u9', now)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repository.saveEvent).not.toHaveBeenCalled();
  });

  it.each([
    ['cancelled', aDetail({ status: 'cancelled' }), 'EVENT_CANCELLED'],
    [
      'over',
      aDetail({
        startsAt: new Date('2026-10-22T16:00:00.000Z'),
        endsAt: new Date('2026-10-22T18:00:00.000Z'),
      }),
      'EVENT_OVER',
    ],
  ])('a %s event is 409 and is not saved', async (_state, detail, code) => {
    const { repository, service } = setup(detail);

    const error = (await service
      .saveEvent('e1', 'u9', now)
      .catch((e: unknown) => e)) as ConflictException;

    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toMatchObject({ code });
    expect(repository.saveEvent).not.toHaveBeenCalled();
  });

  it('an event going on right now can still be saved', async () => {
    const { repository, service } = setup(
      aDetail({
        startsAt: new Date('2026-10-23T07:00:00.000Z'),
        endsAt: new Date('2026-10-23T10:00:00.000Z'),
      }),
    );

    await service.saveEvent('e1', 'u9', now);

    expect(repository.saveEvent).toHaveBeenCalledWith('e1', 'u9');
  });

  it('removing works whatever the event state and returns the detail', async () => {
    const { repository, service } = setup(aDetail({ status: 'cancelled' }));

    await expect(service.unsaveEvent('e1', 'u9', now)).resolves.toMatchObject({
      saved: false,
      status: 'cancelled',
    });
    expect(repository.unsaveEvent).toHaveBeenCalledWith('e1', 'u9');
  });

  it('removing from an event the user no longer sees still removes it, then 403', async () => {
    const { repository, service } = setup(
      groupEventDetail({ visibility: 'members' }),
    );

    await expect(service.unsaveEvent('e1', 'u9', now)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(repository.unsaveEvent).toHaveBeenCalledWith('e1', 'u9');
  });
});

describe('EventsService „Podobné akce“ (#351)', () => {
  const setup = (
    found: PublicEvent[],
    detail: EventDetail | null = aDetail({ lat: 50.1, lng: 14.4 }),
  ): { repository: MockProxy<EventRepository>; service: EventsService } => {
    const repository = mock<EventRepository>();
    repository.findEventDetail.mockResolvedValue(detail);
    repository.findParticipationStatus.mockResolvedValue(null);
    repository.findGroupStanding.mockResolvedValue(null);
    repository.isAdmin.mockResolvedValue(false);
    repository.findPublicEvents.mockResolvedValue(found);
    return {
      repository,
      service: new EventsService(
        repository,
        mock<NotificationService>(),
        mock<EventPreviewCardService>(),
      ),
    };
  };

  it('asks for the activity and its whole category near the event, for the viewer', async () => {
    const { repository, service } = setup([]);

    await service.getSimilarEvents('e1', 'u9', now);

    const filters = {
      activityIds: ['a-deskove-hry'],
      categoryIds: ['c-hry'],
      point: { lat: 50.1, lng: 14.4 },
      viewerId: 'u9',
      membersOnlyOfViewer: true,
    };
    // first only around the event; with too few of its activity there, the whole category
    expect(repository.findPublicEvents).toHaveBeenNthCalledWith(1, {
      filters: { ...filters, radiusKm: SIMILAR_NEAR_KM },
      now,
      limit: SCAN_LIMIT,
    });
    expect(repository.findPublicEvents).toHaveBeenNthCalledWith(2, {
      filters: { ...filters, radiusKm: undefined },
      now,
      limit: SCAN_LIMIT,
    });
  });

  it('enough of the same activity near the event settle it without the whole category', async () => {
    const near = ['e2', 'e3', 'e4', 'e5'].map((id) => anEvent(id, 0));
    const { repository, service } = setup(near);

    const similar = await service.getSimilarEvents('e1', 'u9', now);

    expect(similar.map((event) => event.id)).toEqual(['e2', 'e3', 'e4', 'e5']);
    expect(repository.findPublicEvents).toHaveBeenCalledTimes(1);
  });

  it('without the event itself, the nearest first, at most four, a visitor without a viewer', async () => {
    const found = [
      anEvent('e1', 0),
      anEvent('e2', 0),
      anEvent('e3', 0),
      anEvent('e4', 0),
      anEvent('e5', 0),
      anEvent('e6', 0),
    ];
    const { repository, service } = setup(found);

    const similar = await service.getSimilarEvents('e1', null, now);

    expect(similar.map((event) => event.id)).toEqual(['e2', 'e3', 'e4', 'e5']);
    expect(repository.findPublicEvents).toHaveBeenCalledWith(
      expect.objectContaining({
        filters: expect.objectContaining({ viewerId: undefined }),
      }),
    );
  });

  it('a cancelled event has alternatives too', async () => {
    const { service } = setup(
      [anEvent('e2', 0)],
      aDetail({ status: 'cancelled' }),
    );

    await expect(
      service.getSimilarEvents('e1', 'u9', now),
    ).resolves.toHaveLength(1);
  });

  it.each<[string, EventDetail | null]>([
    ['unknown', null],
    ['deleted', aDetail({ status: 'deleted' })],
    ['hidden', aDetail({ status: 'hidden' })],
  ])('a %s event is 404, as its detail', async (_, detail) => {
    const { repository, service } = setup([], detail);

    await expect(service.getSimilarEvents('e1', 'u9', now)).rejects.toThrow(
      NotFoundException,
    );
    expect(repository.findPublicEvents).not.toHaveBeenCalled();
  });

  it('the superadmin gets no alternatives to a deactivated event either', async () => {
    const { repository, service } = setup([], aDetail({ status: 'hidden' }));
    repository.isAdmin.mockResolvedValue(true);

    await expect(service.getSimilarEvents('e1', 'u9', now)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('a members-only event tells nothing to who may not open it: 401 a visitor, 403 outside the group', async () => {
    const { repository, service } = setup(
      [anEvent('e2', 0)],
      groupEventDetail({ visibility: 'members' }),
    );

    await expect(service.getSimilarEvents('e1', null, now)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(service.getSimilarEvents('e1', 'u9', now)).rejects.toThrow(
      ForbiddenException,
    );
    expect(repository.findPublicEvents).not.toHaveBeenCalled();
  });

  it('a member of the group and the superadmin get the alternatives of a members-only event', async () => {
    const { repository, service } = setup(
      [anEvent('e2', 0)],
      groupEventDetail({ visibility: 'members' }),
    );
    repository.findGroupStanding.mockResolvedValue('member');

    await expect(
      service.getSimilarEvents('e1', 'u9', now),
    ).resolves.toHaveLength(1);

    repository.findGroupStanding.mockResolvedValue(null);
    repository.isAdmin.mockResolvedValue(true);
    await expect(
      service.getSimilarEvents('e1', 'u7', now),
    ).resolves.toHaveLength(1);
  });
});
