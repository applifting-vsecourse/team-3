import { decideReport } from './report';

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
});
