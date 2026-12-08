import { decideUpdate, lifecycleRefusal, UpdateState } from './event-update';

const now = new Date('2026-10-23T08:00:00.000Z');

const aState = (overrides: Partial<UpdateState> = {}): UpdateState => ({
  status: 'published',
  // Saturday 18:00–21:00 Prague time
  startsAt: new Date('2026-10-24T16:00:00.000Z'),
  endsAt: new Date('2026-10-24T19:00:00.000Z'),
  minParticipants: 3,
  maxParticipants: 6,
  approvedCount: 2,
  offAppCount: 0,
  ...overrides,
});

describe('decideUpdate', () => {
  it("a save over someone else's newer change is refused, not undoing it (QA-A266)", () => {
    const opened = new Date('2026-10-22T10:00:00.000Z');
    const savedSince = new Date('2026-10-22T10:05:00.000Z');

    expect(
      decideUpdate(
        aState({ updatedAt: savedSince }),
        { title: 'X' },
        now,
        opened,
      ),
    ).toEqual({ ok: false, refusal: { code: 'EVENT_CHANGED_MEANWHILE' } });
    expect(
      decideUpdate(aState({ updatedAt: opened }), { title: 'X' }, now, opened),
    ).toEqual({ ok: true, data: { title: 'X' } });
    // an older client that sends nothing still saves, as before
    expect(
      decideUpdate(aState({ updatedAt: savedSince }), { title: 'X' }, now),
    ).toEqual({ ok: true, data: { title: 'X' } });
  });

  it('writes the changes as they are when the start stays', () => {
    expect(
      decideUpdate(aState(), { title: 'Deskovky ve středu' }, now),
    ).toEqual({ ok: true, data: { title: 'Deskovky ve středu' } });
  });

  it('moving the start moves the end too, keeping the duration', () => {
    const sunday = new Date('2026-10-25T17:00:00.000Z');

    expect(decideUpdate(aState(), { startsAt: sunday }, now)).toEqual({
      ok: true,
      data: { startsAt: sunday, endsAt: new Date('2026-10-25T20:00:00.000Z') },
    });
  });

  it('moving the start is refused when the moved end would pass the year 9999', () => {
    const state = aState({
      startsAt: new Date('9999-12-31T22:00:00.000Z'),
      endsAt: new Date('9999-12-31T23:59:00.000Z'),
    });

    expect(
      decideUpdate(
        state,
        { startsAt: new Date('9999-12-31T23:00:00.000Z') },
        now,
      ),
    ).toEqual({
      ok: false,
      refusal: {
        code: 'INVALID_END',
        problem: 'Konec akce by vyšel příliš daleko v budoucnosti.',
      },
    });
  });

  it('an end weeks after the start is refused (QA-A029)', () => {
    expect(
      decideUpdate(
        aState(),
        { endsAt: new Date('2026-11-24T19:00:00.000Z') },
        now,
      ),
    ).toEqual({
      ok: false,
      refusal: {
        code: 'INVALID_END',
        problem: 'Akce může trvat nejvýš 14 dní.',
      },
    });
  });

  it('an event without an end stays without one', () => {
    const sunday = new Date('2026-10-25T17:00:00.000Z');

    expect(
      decideUpdate(aState({ endsAt: null }), { startsAt: sunday }, now),
    ).toEqual({ ok: true, data: { startsAt: sunday } });
  });

  it('a cancelled event refuses any change, even one that came before the cancel', () => {
    expect(
      decideUpdate(aState({ status: 'cancelled' }), { title: 'x' }, now),
    ).toEqual({ ok: false, refusal: { code: 'EVENT_CANCELLED' } });
  });

  it('a started event refuses any change', () => {
    expect(
      decideUpdate(aState({ startsAt: now }), { title: 'x' }, now),
    ).toEqual({ ok: false, refusal: { code: 'EVENT_STARTED' } });
  });

  it('the maximum below the approved is refused with the count', () => {
    expect(
      decideUpdate(aState({ approvedCount: 5 }), { maxParticipants: 4 }, now),
    ).toEqual({
      ok: false,
      refusal: {
        code: 'INVALID_CAPACITY',
        problem:
          'Maximum nejde snížit pod počet přihlášených (5). Když se všichni nevejdou, napiš jim nebo někoho odeber ve správě akce.',
      },
    });
  });

  describe('people off the app (#556)', () => {
    // 2 approved of 6
    it('as many as fit next to the approved are written', () => {
      expect(decideUpdate(aState(), { offAppCount: 4 }, now)).toEqual({
        ok: true,
        data: { offAppCount: 4 },
      });
    });

    it('more is refused with how many fit', () => {
      expect(decideUpdate(aState(), { offAppCount: 5 }, now)).toEqual({
        ok: false,
        refusal: {
          code: 'INVALID_CAPACITY',
          problem: 'Mimo aplikaci můžeš zadat nejvýš 4, víc míst akce nemá.',
        },
      });
    });

    it('the stored ones keep the maximum from going below everyone who goes', () => {
      expect(
        decideUpdate(aState({ offAppCount: 3 }), { maxParticipants: 4 }, now),
      ).toMatchObject({ ok: false, refusal: { code: 'INVALID_CAPACITY' } });
      expect(
        decideUpdate(aState({ offAppCount: 3 }), { maxParticipants: 5 }, now),
      ).toMatchObject({ ok: true });
    });

    it('a cancelled or started event takes no change of them either', () => {
      expect(
        decideUpdate(aState({ status: 'cancelled' }), { offAppCount: 1 }, now),
      ).toEqual({ ok: false, refusal: { code: 'EVENT_CANCELLED' } });
    });
  });

  describe('an end the organizer sets', () => {
    const state = aState();

    it('is written as sent when it comes after the start', () => {
      const endsAt = new Date(state.startsAt.getTime() + 3 * 3600_000);

      expect(decideUpdate(state, { endsAt }, now)).toEqual({
        ok: true,
        data: { endsAt },
      });
    });

    it('can be cleared', () => {
      expect(decideUpdate(state, { endsAt: null }, now)).toEqual({
        ok: true,
        data: { endsAt: null },
      });
    });

    it('is refused when it is not after the stored start', () => {
      expect(decideUpdate(state, { endsAt: state.startsAt }, now)).toEqual({
        ok: false,
        refusal: { code: 'INVALID_END', problem: 'Konec musí být po začátku.' },
      });
    });

    it('is checked against a start moved in the same change, and not shifted', () => {
      const startsAt = new Date('2026-10-25T17:00:00.000Z');
      const endsAt = new Date('2026-10-25T16:00:00.000Z');

      expect(decideUpdate(state, { startsAt, endsAt }, now)).toEqual({
        ok: false,
        refusal: { code: 'INVALID_END', problem: 'Konec musí být po začátku.' },
      });
      const later = new Date('2026-10-25T21:00:00.000Z');
      expect(decideUpdate(state, { startsAt, endsAt: later }, now)).toEqual({
        ok: true,
        data: { startsAt, endsAt: later },
      });
    });
  });
});

describe('lifecycleRefusal', () => {
  it('lets a published future event change', () => {
    expect(lifecycleRefusal(aState(), now)).toBeNull();
  });

  it.each(['hidden', 'deleted'] as const)(
    'a %s event does not change: it is restored first (#308)',
    (status) => {
      expect(lifecycleRefusal(aState({ status }), now)).toEqual({
        code: 'EVENT_HIDDEN',
      });
    },
  );
});
