import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateEventDto } from './update-event.dto';

const invalid = (body: Record<string, unknown>): string[] =>
  validateSync(plainToInstance(UpdateEventDto, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  }).map((error) => error.property);

describe('UpdateEventDto', () => {
  it('every editable field is optional', () => {
    expect(invalid({})).toEqual([]);
    expect(invalid({ title: 'Nový název', maxParticipants: 8 })).toEqual([]);
  });

  it('people off the app (#556): a whole number from 0, never null; the maximum is checked by the service', () => {
    expect(invalid({ offAppCount: 0 })).toEqual([]);
    expect(invalid({ offAppCount: 12 })).toEqual([]);
    expect(invalid({ offAppCount: -1 })).toEqual(['offAppCount']);
    expect(invalid({ offAppCount: 2.5 })).toEqual(['offAppCount']);
    expect(invalid({ offAppCount: null })).toEqual(['offAppCount']);
    expect(invalid({ offAppCount: 501 })).toEqual(['offAppCount']);
  });

  it('the end is a date-time, and null clears it', () => {
    expect(invalid({ endsAt: '2026-11-02T20:00:00.000Z' })).toEqual([]);
    expect(invalid({ endsAt: null })).toEqual([]);
    expect(invalid({ endsAt: 'zítra' })).toEqual(['endsAt']);
  });

  it('the practical facts can change, and null clears each of them (#543)', () => {
    expect(invalid({ priceCzk: 0, level: 'all', whatToBring: 'Pití' })).toEqual(
      [],
    );
    expect(invalid({ priceCzk: null, level: null, whatToBring: null })).toEqual(
      [],
    );
    expect(
      invalid({
        priceCzk: -5,
        level: 'pro',
        whatToBring: 'x'.repeat(201),
      }).sort(),
    ).toEqual(['level', 'priceCzk', 'whatToBring']);
  });

  it('the activity and the way of joining cannot be changed', () => {
    expect(
      invalid({ activityId: 'a1', approvalMode: 'approval' }).sort(),
    ).toEqual(['activityId', 'approvalMode']);
  });

  it("a start a Date can't read (an ISO week date) is a 400, not a 500", () => {
    expect(invalid({ startsAt: '2027-W10-3' })).toEqual(['startsAt']);
    expect(invalid({ startsAt: '2026-11-02T17:00:00.000Z' })).toEqual([]);
  });

  it("an end a Date can't read, or the year 10000 in UTC, is a 400 too; null still clears it", () => {
    expect(invalid({ endsAt: '2027-W10-3' })).toEqual(['endsAt']);
    expect(invalid({ endsAt: '2026-11-02T19:00:00,5Z' })).toEqual(['endsAt']);
    expect(invalid({ endsAt: '9999-12-31T23:30:00-01:00' })).toEqual([
      'endsAt',
    ]);
    expect(invalid({ endsAt: null })).toEqual([]);
  });

  it('the e-mail for each sign-up can change, as a yes or no (#86)', () => {
    expect(invalid({ emailOnJoin: true })).toEqual([]);
    expect(invalid({ emailOnJoin: false })).toEqual([]);
    expect(invalid({ emailOnJoin: null })).toEqual(['emailOnJoin']);
    expect(invalid({ emailOnJoin: 'ano' })).toEqual(['emailOnJoin']);
  });

  it('nor the organizer', () => {
    expect(invalid({ organizerUserId: 'someone-else' })).toEqual([
      'organizerUserId',
    ]);
  });

  it('keeps the same field rules as creating: min ≥ 1, numbers for coordinates, a non-empty title', () => {
    expect(invalid({ minParticipants: 0 })).toEqual(['minParticipants']);
    expect(invalid({ lat: '50.1', lng: 14.45 })).toEqual(['lat']);
    expect(invalid({ title: '  ' })).toEqual(['title']);
  });

  it('null is a 400 for fields that must have a value; the description and the maximum may be cleared', () => {
    expect(
      invalid({
        title: null,
        localityId: null,
        address: null,
        startsAt: null,
        minParticipants: null,
      }).sort(),
    ).toEqual([
      'address',
      'localityId',
      'minParticipants',
      'startsAt',
      'title',
    ]);
    expect(invalid({ description: null })).toEqual([]);
    // PO 26. 11.: null removes the maximum
    expect(invalid({ maxParticipants: null })).toEqual([]);
  });

  it('the place moves with both coordinates or not at all', () => {
    expect(invalid({ lat: 50.1 })).toEqual(['lng']);
    expect(invalid({ lng: 14.45 })).toEqual(['lat']);
    expect(invalid({ lat: null, lng: null }).sort()).toEqual(['lat', 'lng']);
    expect(invalid({ lat: 50.1, lng: 14.45 })).toEqual([]);
  });
});
