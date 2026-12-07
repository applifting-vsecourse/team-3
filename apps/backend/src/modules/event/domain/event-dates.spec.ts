import {
  durationProblem,
  MAX_EVENT_DAYS,
  startAheadProblem,
} from './event-dates';

const now = new Date('2026-12-06T10:00:00.000Z');
const days = (count: number): number => count * 24 * 60 * 60 * 1000;

describe('how far ahead and how long an event may be (QA-A029)', () => {
  it('starts at most two years ahead', () => {
    expect(
      startAheadProblem(new Date(now.getTime() + days(730)), now),
    ).toBeNull();
    expect(startAheadProblem(new Date(now.getTime() + days(731)), now)).toBe(
      'Termín může být nejvýš 2 roky dopředu.',
    );
  });

  it(`lasts at most ${MAX_EVENT_DAYS} days; no end is fine`, () => {
    const start = new Date('2027-01-10T08:00:00.000Z');
    expect(durationProblem(start, null)).toBeNull();
    expect(
      durationProblem(start, new Date(start.getTime() + days(14))),
    ).toBeNull();
    expect(
      durationProblem(start, new Date(start.getTime() + days(14) + 1)),
    ).toBe('Akce může trvat nejvýš 14 dní.');
    // the year 9999 that made an event „probíhá“ for ever
    expect(
      durationProblem(start, new Date('9999-12-31T00:00:00.000Z')),
    ).not.toBeNull();
  });
});
