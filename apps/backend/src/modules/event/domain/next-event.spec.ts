import {
  NextEventCandidate,
  NextEventSource,
  pickNextEvent,
} from './next-event';

const at = (day: number): Date => new Date(Date.UTC(2026, 11, day, 16));

const candidate = (
  id: string,
  day: number,
  overrides: Partial<NextEventCandidate> = {},
): NextEventCandidate => ({
  id,
  title: `Akce ${id}`,
  startsAt: at(day),
  activityId: 'a-deskovky',
  organizerUserId: 'u-org',
  groupId: null,
  ...overrides,
});

const ownEvent: NextEventSource = {
  id: 'past',
  activityId: 'a-deskovky',
  organizerId: 'u-org',
  groupId: null,
};
const groupEvent: NextEventSource = { ...ownEvent, groupId: 'g1' };

describe('pickNextEvent (#548)', () => {
  it('the soonest event of the same organizer, with its id, title and start', () => {
    expect(
      pickNextEvent(ownEvent, [candidate('e1', 3), candidate('e2', 5)]),
    ).toEqual({ id: 'e1', title: 'Akce e1', startsAt: at(3) });
  });

  it('prefers the same activity over a sooner one of another', () => {
    const next = pickNextEvent(ownEvent, [
      candidate('beh', 2, { activityId: 'a-beh' }),
      candidate('deskovky', 9),
    ]);
    expect(next?.id).toBe('deskovky');
  });

  it('else the soonest of any activity', () => {
    const next = pickNextEvent(ownEvent, [
      candidate('beh', 2, { activityId: 'a-beh' }),
      candidate('joga', 4, { activityId: 'a-joga' }),
    ]);
    expect(next?.id).toBe('beh');
  });

  it("a group's event looks in its group, whoever of its admins organizes it", () => {
    const next = pickNextEvent(groupEvent, [
      candidate('same-organizer-no-group', 2),
      candidate('other-group', 3, { groupId: 'g2' }),
      candidate('in-group', 4, { groupId: 'g1', organizerUserId: 'u-other' }),
    ]);
    expect(next?.id).toBe('in-group');
  });

  it("another organizer's events never count for a personal event", () => {
    expect(
      pickNextEvent(ownEvent, [
        candidate('other', 2, { organizerUserId: 'u-other' }),
      ]),
    ).toBeNull();
  });

  it('never the event itself', () => {
    expect(pickNextEvent(ownEvent, [candidate('past', 2)])).toBeNull();
  });

  it('nothing without candidates', () => {
    expect(pickNextEvent(ownEvent, [])).toBeNull();
  });
});
