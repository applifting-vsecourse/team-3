import type { PublicEvent } from '@/modules/event/domain/event';
import { PublicEventResponseDto } from './public-event.response.dto';

// #346: a viewer close to nobody: names by the nickname alone
const NOBODY: ReadonlySet<string> = new Set();

const anEvent = (overrides: Partial<PublicEvent> = {}): PublicEvent => ({
  id: 'e1',
  title: 'Volejbal pro pokročilé',
  summary: null,
  startsAt: new Date('2026-12-02T17:00:00.000Z'),
  endsAt: null,
  address: 'Městská hala Vodova, Vodova 108, Brno',
  lat: 49.2185,
  lng: 16.592,
  activity: {
    id: 'a1',
    slug: 'volejbal',
    name: 'Volejbal',
    keywords: ['odbíjená'],
    category: { id: 'c1', slug: 'sport', name: 'Sport', icon: 'ball' },
  },
  locality: { id: 'l1', slug: 'brno', name: 'Brno' },
  organizer: { id: 'u-org', name: 'Petra', nickname: 'Petra' },
  group: null,
  minParticipants: 6,
  maxParticipants: 12,
  approvalMode: 'approval',
  capacity: {
    approvedCount: 5,
    offAppCount: 0,
    missingToMin: 1,
    freeSpots: 7,
    isFull: false,
  },
  isPromoted: false,
  imageKey: null,
  distanceKm: null,
  ...overrides,
});

describe('PublicEventResponseDto', () => {
  // QA-06: the landing page asks for a request instead of promising the event takes place
  it('sends how joining works, so a list card can tell a request from a sign-up', () => {
    expect(PublicEventResponseDto.fromDomain(anEvent(), NOBODY)).toMatchObject({
      approvalMode: 'approval',
      missingToMin: 1,
    });
    expect(
      PublicEventResponseDto.fromDomain(
        anEvent({ approvalMode: 'open' }),
        NOBODY,
      ).approvalMode,
    ).toBe('open');
  });

  it('keeps the search keywords out of the API', () => {
    expect(
      PublicEventResponseDto.fromDomain(anEvent(), NOBODY).activity,
    ).not.toHaveProperty('keywords');
  });

  it('a visitor: no role and a public event (QA-06, QA-13)', () => {
    expect(PublicEventResponseDto.fromDomain(anEvent(), NOBODY)).toMatchObject({
      viewerRole: null,
      membersOnly: false,
    });
  });

  it.each(['organizer', 'approved', 'pending'] as const)(
    "sends the viewer's role %s (QA-06)",
    (viewerRole) => {
      expect(
        PublicEventResponseDto.fromDomain(anEvent({ viewerRole }), NOBODY)
          .viewerRole,
      ).toBe(viewerRole);
    },
  );

  it('says a members-only event is one (QA-13)', () => {
    expect(
      PublicEventResponseDto.fromDomain(anEvent({ membersOnly: true }), NOBODY)
        .membersOnly,
    ).toBe(true);
  });
});
