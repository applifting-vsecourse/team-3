import { decideReport, toRatingSnapshot } from './report';

describe('decideReport (#542)', () => {
  it('a new report of someone else’s event or profile is created', () => {
    expect(
      decideReport('event', { isOwnTarget: false, hasOpenReport: false }),
    ).toEqual({ ok: true, outcome: 'created' });
    expect(
      decideReport('user', { isOwnTarget: false, hasOpenReport: false }),
    ).toEqual({ ok: true, outcome: 'created' });
  });

  it('a second open report of the same target is a duplicate, not a new row', () => {
    expect(
      decideReport('event', { isOwnTarget: false, hasOpenReport: true }),
    ).toEqual({ ok: true, outcome: 'duplicate' });
  });

  it('the organizer can’t report their own event, nobody themselves', () => {
    expect(
      decideReport('event', { isOwnTarget: true, hasOpenReport: false }),
    ).toEqual({ ok: false, refusal: 'OWN_EVENT' });
    expect(
      decideReport('user', { isOwnTarget: true, hasOpenReport: false }),
    ).toEqual({ ok: false, refusal: 'CANNOT_REPORT_SELF' });
  });

  it('a group’s admin can’t report it, an author their rating (#67)', () => {
    expect(
      decideReport('group', { isOwnTarget: true, hasOpenReport: false }),
    ).toEqual({ ok: false, refusal: 'OWN_GROUP' });
    expect(
      decideReport('rating', { isOwnTarget: true, hasOpenReport: false }),
    ).toEqual({ ok: false, refusal: 'OWN_RATING' });
    expect(
      decideReport('participant_rating', {
        isOwnTarget: true,
        hasOpenReport: false,
      }),
    ).toEqual({ ok: false, refusal: 'OWN_RATING' });
  });

  it('a deactivated group can’t be reported (#67)', () => {
    expect(
      decideReport('group', {
        isOwnTarget: false,
        isInactive: true,
        hasOpenReport: false,
      }),
    ).toEqual({ ok: false, refusal: 'GROUP_INACTIVE' });
  });

  it('any rating is reported, stars alone too (#67: a spiteful 1★ has no words)', () => {
    expect(
      decideReport('participant_rating', {
        isOwnTarget: false,
        hasOpenReport: false,
      }),
    ).toEqual({ ok: true, outcome: 'created' });
    expect(
      decideReport('rating', { isOwnTarget: false, hasOpenReport: true }),
    ).toEqual({ ok: true, outcome: 'duplicate' });
  });
});

describe('toRatingSnapshot (#67)', () => {
  it('reads back a rating’s snapshot, with or without the organizer’s stars', () => {
    expect(
      toRatingSnapshot({ stars: 1, organizerStars: null, comment: null }),
    ).toEqual({ stars: 1, organizerStars: null, comment: null });
    expect(
      toRatingSnapshot({ stars: 5, organizerStars: null, comment: 'Díky.' }),
    ).toEqual({ stars: 5, organizerStars: null, comment: 'Díky.' });
    expect(
      toRatingSnapshot({ stars: 1, organizerStars: 2, comment: 'Ne.' }),
    ).toEqual({ stars: 1, organizerStars: 2, comment: 'Ne.' });
  });

  it('is null without one or for anything else stored', () => {
    expect(toRatingSnapshot(null)).toBeNull();
    expect(toRatingSnapshot('text')).toBeNull();
    expect(toRatingSnapshot({ stars: 5 })).toBeNull();
    expect(
      toRatingSnapshot({ stars: 5, organizerStars: null, comment: 3 }),
    ).toBeNull();
    expect(
      toRatingSnapshot({ stars: '5', organizerStars: null, comment: 'x' }),
    ).toBeNull();
    expect(
      toRatingSnapshot({ stars: 5, organizerStars: 'x', comment: 'x' }),
    ).toBeNull();
  });
});
