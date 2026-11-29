import { hasFreePlace, placeFreedCutoff } from './place-freed';

const now = new Date('2026-11-29T10:00:00.000Z');
const tomorrow = new Date('2026-11-30T17:00:00.000Z');

describe('hasFreePlace (PO-08, #547)', () => {
  it('fewer approved than the maximum, before the start: a place to take', () => {
    expect(
      hasFreePlace(
        { startsAt: tomorrow, approvedCount: 5, maxParticipants: 6 },
        now,
      ),
    ).toBe(true);
  });

  it('no maximum: always a place', () => {
    expect(
      hasFreePlace(
        { startsAt: tomorrow, approvedCount: 40, maxParticipants: null },
        now,
      ),
    ).toBe(true);
  });

  it('full again – somebody took it meanwhile: nobody is told', () => {
    expect(
      hasFreePlace(
        { startsAt: tomorrow, approvedCount: 6, maxParticipants: 6 },
        now,
      ),
    ).toBe(false);
  });

  it('started: there is nothing to join any more', () => {
    expect(
      hasFreePlace(
        { startsAt: now, approvedCount: 1, maxParticipants: 6 },
        now,
      ),
    ).toBe(false);
  });
});

describe('placeFreedCutoff (review #550)', () => {
  it('is half an hour back: who was told since is not told again', () => {
    expect(placeFreedCutoff(now)).toEqual(new Date('2026-11-29T09:30:00.000Z'));
  });
});
