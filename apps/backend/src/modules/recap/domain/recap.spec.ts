import {
  activityCounts,
  crewOf,
  eventDays,
  eventsByMonth,
  firstTimeActivities,
  organizingOf,
  personaOf,
  recapNumbers,
  topLocality,
  type RecapEventRecord,
} from './recap';

const activity = (id: string, category = 'hry') => ({
  id,
  slug: id,
  name: id,
  category: { slug: category, icon: 'ball' },
});
const person = (id: string) => ({ id, nickname: id, name: `${id} Plné` });

let sequence = 0;
// a Tuesday at 17:00 in Prague, two hours long, with nobody else
const event = (given: Partial<RecapEventRecord> = {}): RecapEventRecord => ({
  id: `e${sequence++}`,
  title: 'Akce',
  startsAt: new Date('2026-11-10T16:00:00Z'),
  endsAt: new Date('2026-11-10T18:00:00Z'),
  minParticipants: 2,
  offAppCount: 0,
  approvedCount: 4,
  activity: activity('deskovky'),
  locality: { id: 'praha', slug: 'praha', name: 'Praha' },
  lat: 50,
  lng: 14,
  visibility: 'public',
  people: [],
  ...given,
});
const none = organizingOf([]);

describe('recapNumbers', () => {
  it('counts events, whole hours and different activities', () => {
    expect(
      recapNumbers([
        event(),
        event({ endsAt: new Date('2026-11-10T17:30:00Z') }),
        event({ activity: activity('běh'), endsAt: null }),
      ]),
    ).toEqual({ events: 3, hours: 4, activities: 2 });
  });

  it('says no hours when no event has an end, not 0', () => {
    expect(recapNumbers([event({ endsAt: null })]).hours).toBeNull();
    expect(recapNumbers([]).hours).toBeNull();
  });
});

describe('what I did most', () => {
  it('the most frequent activity and place, a tie in Czech order', () => {
    const events = [
      event({ activity: activity('šachy') }),
      event({ activity: activity('čtení') }),
      event({ locality: { id: 'brno', slug: 'brno', name: 'Brno' } }),
    ];
    expect(
      activityCounts([...events, event({ activity: activity('šachy') })]).map(
        ({ activity: { id }, count }) => [id, count],
      ),
    ).toEqual([
      ['šachy', 2],
      ['čtení', 1],
      ['deskovky', 1],
    ]);
    expect(topLocality(events)).toEqual({
      id: 'praha',
      slug: 'praha',
      name: 'Praha',
      count: 2,
    });
    expect(activityCounts([])).toEqual([]);
    expect(topLocality([])).toBeNull();
  });

  it('„Poprvé“ only for what I was never at before, each once', () => {
    const events = [
      event({ activity: activity('lezení') }),
      event({ activity: activity('lezení') }),
      event({ activity: activity('běh') }),
    ];
    expect(
      firstTimeActivities(events, new Set(['běh'])).map(({ id }) => id),
    ).toEqual(['lezení']);
  });
});

describe('crewOf', () => {
  it('who I met and how many times, the most frequent first', () => {
    expect(
      crewOf([
        event({ people: [person('adam'), person('petr')] }),
        event({ people: [person('petr')] }),
      ]).map(({ person: { id }, together }) => [id, together]),
    ).toEqual([
      ['petr', 2],
      ['adam', 1],
    ]);
  });
});

describe('organizingOf', () => {
  it('counts people only at those that took place, off the app too', () => {
    expect(
      organizingOf([
        event({ approvedCount: 3, offAppCount: 2 }),
        event({ approvedCount: 1, minParticipants: 6 }),
        event({ approvedCount: 1, visibility: 'members' }),
      ]),
    ).toEqual({ organized: 3, held: 1, people: 5, unfilled: 2, toppable: 1 });
  });
});

describe('personaOf', () => {
  const at = (iso: string, id = 'deskovky') =>
    event({ startsAt: new Date(iso), activity: activity(id) });

  it('nobody anywhere is the couch, one event a start', () => {
    expect(personaOf([], none)).toBe('couch');
    expect(personaOf([event()], none)).toBe('starter');
  });

  it('two events of mine that took place make an organizer, before anything else', () => {
    expect(personaOf([], organizingOf([event(), event()]))).toBe('organizer');
    expect(
      personaOf([], organizingOf([event(), event({ approvedCount: 0 })])),
    ).toBe('starter');
  });

  it('whoever organized is never the couch, even when nobody came', () => {
    expect(personaOf([], organizingOf([event({ approvedCount: 0 })]))).toBe(
      'starter',
    );
  });

  it('the same person at three events and half of them', () => {
    const people = [person('petr')];
    const together = event({ people });
    expect(personaOf([together, together, together], none)).toBe('partner');
    // twice is a coincidence
    expect(personaOf([together, together], none)).toBe('regular');
  });

  it('hosting twice a year only stands out relative to attendance', () => {
    const host = organizingOf([event(), event()]);
    const visits = Array.from({ length: 30 }, () => event());
    expect(personaOf(visits, host, 'year')).toBe('regular');
    expect(personaOf(visits.slice(0, 4), host, 'year')).toBe('organizer');
    expect(personaOf(visits.slice(0, 5), host, 'year')).toBe('regular');
    expect(personaOf([], host, 'year')).toBe('organizer');
  });

  it('exploring a year takes six different activities', () => {
    const visits = Array.from({ length: 6 }, (_, id) =>
      event({ activity: activity(String(id)) }),
    );
    expect(personaOf(visits.slice(0, 5), none, 'year')).toBe('regular');
    expect(personaOf(visits, none, 'year')).toBe('explorer');
  });

  it('three different activities', () => {
    expect(
      personaOf(
        ['běh', 'šachy', 'lezení'].map((id) =>
          event({ activity: activity(id) }),
        ),
        none,
      ),
    ).toBe('explorer');
  });

  it('mostly team sports', () => {
    const team = event({ activity: activity('florbal', 'tymove-sporty') });
    expect(personaOf([team, team, event()], none)).toBe('team');
    expect(personaOf([team, event()], none)).toBe('regular');
  });

  it('by when they start, in Prague time', () => {
    // 8:00, 19:00 and a Saturday
    const morning = at('2026-11-10T07:00:00Z');
    const evening = at('2026-11-10T18:00:00Z');
    const saturday = at('2026-11-14T13:00:00Z');
    expect(personaOf([morning, morning], none)).toBe('early');
    expect(personaOf([evening, evening], none)).toBe('night');
    expect(personaOf([saturday, saturday], none)).toBe('weekend');
    expect(personaOf([event(), event()], none)).toBe('regular');
  });
});

describe('eventDays', () => {
  it('the Prague days in order, two events of one day once', () => {
    expect(
      eventDays([
        // 0:30 on 21. 11. in Prague
        event({ startsAt: new Date('2026-11-20T23:30:00Z') }),
        event(),
        event(),
      ]),
    ).toEqual([10, 21]);
  });
});

describe('eventsByMonth', () => {
  it('by the Prague month', () => {
    const months = eventsByMonth([
      event(),
      // 0:30 on 1. 12. in Prague
      event({ startsAt: new Date('2026-11-30T23:30:00Z') }),
    ]);
    expect(months).toHaveLength(12);
    expect(months[10]).toBe(1);
    expect(months[11]).toBe(1);
  });
});
