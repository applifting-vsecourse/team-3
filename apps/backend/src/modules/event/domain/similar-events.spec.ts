import { computeCapacity } from './capacity';
import type { PublicEvent } from './event';
import {
  isSettledNear,
  pickSimilarEvents,
  SIMILAR_EVENTS_SHOWN,
  type SimilarSource,
} from './similar-events';

const source: SimilarSource = {
  id: 'self',
  activityId: 'a-beh',
  categoryId: 'c-sport',
  lat: 50,
  lng: 14,
};

const event = (id: string, activityId: string): PublicEvent => ({
  id,
  title: id,
  summary: null,
  distanceKm: null,
  startsAt: new Date('2026-12-20T16:00:00.000Z'),
  endsAt: null,
  address: 'Praha',
  lat: 50,
  lng: 14,
  activity: {
    id: activityId,
    slug: activityId,
    name: activityId,
    keywords: [],
    category: { id: 'c-sport', slug: 'sport', name: 'Sport', icon: 'run' },
  },
  locality: { id: 'l', slug: 'praha', name: 'Praha' },
  organizer: { id: 'u1', name: 'Petra', nickname: 'Petra' },
  group: null,
  minParticipants: 3,
  maxParticipants: 6,
  approvalMode: 'open',
  capacity: computeCapacity(
    { minParticipants: 3, maxParticipants: 6, offAppCount: 0 },
    0,
  ),
  isPromoted: false,
  imageKey: null,
});

describe('pickSimilarEvents (#351)', () => {
  it('the same activity first, then the category, each in the order of distance it came in', () => {
    const candidates = [
      event('kolo-blizko', 'a-kolo'),
      event('beh-blizko', 'a-beh'),
      event('plavani', 'a-plavani'),
      event('beh-daleko', 'a-beh'),
    ];

    expect(
      pickSimilarEvents(source, candidates).map((found) => found.id),
    ).toEqual(['beh-blizko', 'beh-daleko', 'kolo-blizko', 'plavani']);
  });

  it('never the event itself', () => {
    const candidates = [event('self', 'a-beh'), event('jina', 'a-beh')];

    expect(
      pickSimilarEvents(source, candidates).map((found) => found.id),
    ).toEqual(['jina']);
  });

  it('at most four, and none when nothing is similar', () => {
    const many = Array.from({ length: 9 }, (_, index) =>
      event(`e${index}`, 'a-beh'),
    );

    expect(SIMILAR_EVENTS_SHOWN).toBe(4);
    expect(pickSimilarEvents(source, many)).toHaveLength(4);
    expect(pickSimilarEvents(source, [event('self', 'a-beh')])).toEqual([]);
    expect(pickSimilarEvents(source, [])).toEqual([]);
  });

  it('by distance whatever order they came in: a list with a radius puts topped events first', () => {
    const candidates = [
      {
        ...event('beh-topovany-daleko', 'a-beh'),
        distanceKm: 20,
        isPromoted: true,
      },
      { ...event('beh-blizko', 'a-beh'), distanceKm: 2 },
    ];

    expect(
      pickSimilarEvents(source, candidates).map((found) => found.id),
    ).toEqual(['beh-blizko', 'beh-topovany-daleko']);
  });
});

describe('isSettledNear (#351)', () => {
  it('four others of the same activity nearby settle it, the event itself and the category do not count', () => {
    const three = ['b1', 'b2', 'b3'].map((id) => event(id, 'a-beh'));

    expect(isSettledNear(source, [...three, event('b4', 'a-beh')])).toBe(true);
    expect(
      isSettledNear(source, [
        ...three,
        event('self', 'a-beh'),
        event('kolo', 'a-kolo'),
      ]),
    ).toBe(false);
  });
});
