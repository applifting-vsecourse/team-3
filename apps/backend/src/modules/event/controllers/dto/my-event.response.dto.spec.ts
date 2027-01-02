import type { MyEvent } from '@/modules/event/domain/event';
import { MyEventResponseDto } from './my-event.response.dto';

// #346: a viewer close to nobody: names by the nickname alone
const NOBODY: ReadonlySet<string> = new Set();

const anEvent = (overrides: Partial<MyEvent> = {}): MyEvent => ({
  id: 'e1',
  title: 'Deskovky',
  summary: null,
  startsAt: new Date('2026-10-24T16:00:00.000Z'),
  endsAt: null,
  address: 'Herna Karlín, Křižíkova 52, Praha 8',
  lat: 50.09,
  lng: 14.45,
  activity: {
    id: 'a1',
    slug: 'deskove-hry',
    name: 'Deskové hry',
    keywords: [],
    category: { id: 'c1', slug: 'hry', name: 'Hry', icon: 'dice' },
  },
  locality: { id: 'l1', slug: 'praha-8', name: 'Praha 8' },
  organizer: { id: 'u-org', name: 'Petra', nickname: 'Petra' },
  group: null,
  minParticipants: 3,
  maxParticipants: 6,
  approvalMode: 'open',
  capacity: {
    approvedCount: 5,
    offAppCount: 0,
    missingToMin: 0,
    freeSpots: 1,
    isFull: false,
  },
  isPromoted: false,
  imageKey: null,
  distanceKm: null,
  status: 'published',
  myParticipation: 'approved',
  isOnWaitlist: false,
  pendingRequests: null,
  myEventStars: null,
  myRatingDeleted: false,
  ...overrides,
});

describe('MyEventResponseDto (B-035, #367)', () => {
  it('sends the stars I gave, for „tvoje ★ N“ in Proběhlé', () => {
    expect(
      MyEventResponseDto.fromDomain(anEvent({ myEventStars: 4 }), NOBODY),
    ).toMatchObject({ myEventStars: 4, myParticipation: 'approved' });
  });

  it('says when moderation deleted my rating: no stars, no „Ohodnotit“', () => {
    expect(
      MyEventResponseDto.fromDomain(anEvent({ myRatingDeleted: true }), NOBODY),
    ).toMatchObject({ myEventStars: null, myRatingDeleted: true });
  });

  it('null while I have not rated it: the card offers „Ohodnotit“', () => {
    expect(
      MyEventResponseDto.fromDomain(anEvent(), NOBODY).myEventStars,
    ).toBeNull();
  });

  it('„Příště“ (#548): the next date with its id, title and start, null without one', () => {
    const startsAt = new Date('2026-11-07T16:00:00.000Z');
    expect(
      MyEventResponseDto.fromDomain(
        anEvent({ nextEvent: { id: 'e2', title: 'Deskovky 2', startsAt } }),
        NOBODY,
      ).nextEvent,
    ).toEqual({ id: 'e2', title: 'Deskovky 2', startsAt });
    expect(
      MyEventResponseDto.fromDomain(anEvent(), NOBODY).nextEvent,
    ).toBeNull();
  });

  it('until when it is topped and promoted, null when the event carries neither', () => {
    const promotedUntil = new Date('2026-10-24T16:00:00.000Z');
    const recommendedUntil = new Date('2026-10-23T16:30:00.000Z');
    expect(
      MyEventResponseDto.fromDomain(
        anEvent({ promotedUntil, recommendedUntil }),
        NOBODY,
      ),
    ).toMatchObject({ promotedUntil, recommendedUntil });
    expect(MyEventResponseDto.fromDomain(anEvent(), NOBODY)).toMatchObject({
      promotedUntil: null,
      recommendedUntil: null,
    });
  });
});
