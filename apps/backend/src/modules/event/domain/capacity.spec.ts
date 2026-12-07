import {
  Capacity,
  capacityChangeProblem,
  computeCapacity,
  matchesCapacity,
  missingToMinimum,
  takenPlaces,
  wouldOverfill,
} from './capacity';

const limits = { minParticipants: 4, maxParticipants: 12, offAppCount: 0 };

describe('computeCapacity', () => {
  // PO 26. 11.: the maximum is optional
  it('without a maximum: no free-spot count and never full', () => {
    expect(
      computeCapacity(
        { minParticipants: 4, maxParticipants: null, offAppCount: 0 },
        40,
      ),
    ).toEqual({
      approvedCount: 40,
      offAppCount: 0,
      missingToMin: 0,
      freeSpots: null,
      isFull: false,
    });
  });

  it('nobody approved: the whole minimum is missing, all places free', () => {
    expect(computeCapacity(limits, 0)).toEqual({
      approvedCount: 0,
      offAppCount: 0,
      missingToMin: 4,
      freeSpots: 12,
      isFull: false,
    });
  });

  it('one below the minimum: one person missing', () => {
    expect(computeCapacity(limits, 3)).toMatchObject({
      missingToMin: 1,
      freeSpots: 9,
      isFull: false,
    });
  });

  it('exactly at the minimum: nobody missing, still free places', () => {
    expect(computeCapacity(limits, 4)).toMatchObject({
      missingToMin: 0,
      freeSpots: 8,
      isFull: false,
    });
  });

  it('one place left is not full', () => {
    expect(computeCapacity(limits, 11)).toMatchObject({
      freeSpots: 1,
      isFull: false,
    });
  });

  it('at the maximum: full, no free places', () => {
    expect(computeCapacity(limits, 12)).toEqual({
      approvedCount: 12,
      offAppCount: 0,
      missingToMin: 0,
      freeSpots: 0,
      isFull: true,
    });
  });

  it('over the maximum (e.g. lowered later): full, free places never negative', () => {
    expect(computeCapacity(limits, 13)).toMatchObject({
      freeSpots: 0,
      isFull: true,
    });
  });

  it('min equal to max: missing people until it is full', () => {
    const exact = { minParticipants: 4, maxParticipants: 4, offAppCount: 0 };
    expect(computeCapacity(exact, 3)).toMatchObject({
      missingToMin: 1,
      freeSpots: 1,
      isFull: false,
    });
    expect(computeCapacity(exact, 4)).toMatchObject({
      missingToMin: 0,
      isFull: true,
    });
  });

  // #556: 3 from the app and 5 who came to the organizer – 8 people go
  describe('with people off the app (#556)', () => {
    const offApp = { minParticipants: 6, maxParticipants: 10, offAppCount: 5 };

    it('they count to the minimum: 3 in the app + 5 off it reach a minimum of 6', () => {
      expect(computeCapacity(offApp, 3)).toEqual({
        approvedCount: 3,
        offAppCount: 5,
        missingToMin: 0,
        freeSpots: 2,
        isFull: false,
      });
    });

    it('below the minimum even with them: only the rest is missing', () => {
      expect(computeCapacity({ ...offApp, offAppCount: 2 }, 1)).toMatchObject({
        missingToMin: 3,
        freeSpots: 7,
      });
    });

    it('they fill the maximum: 5 approved + 5 off the app of 10 is full', () => {
      expect(computeCapacity(offApp, 5)).toMatchObject({
        freeSpots: 0,
        isFull: true,
      });
    });

    it('nobody in the app yet, the off-app people alone', () => {
      expect(computeCapacity(offApp, 0)).toMatchObject({
        approvedCount: 0,
        offAppCount: 5,
        missingToMin: 1,
        freeSpots: 5,
      });
    });

    it('without a maximum they never fill it', () => {
      expect(
        computeCapacity({ ...offApp, maxParticipants: null }, 300),
      ).toMatchObject({ freeSpots: null, isFull: false, missingToMin: 0 });
    });

    it('approvedCount stays the people on the list, not the total', () => {
      expect(computeCapacity(offApp, 3).approvedCount).toBe(3);
    });
  });
});

describe('the shared headcount (#556)', () => {
  it('takenPlaces adds the two kinds', () => {
    expect(takenPlaces({ approvedCount: 3, offAppCount: 5 })).toBe(8);
    expect(takenPlaces({ approvedCount: 0, offAppCount: 0 })).toBe(0);
  });

  it('missingToMinimum counts both and is never negative', () => {
    expect(missingToMinimum(6, { approvedCount: 3, offAppCount: 2 })).toBe(1);
    expect(missingToMinimum(6, { approvedCount: 3, offAppCount: 5 })).toBe(0);
    expect(missingToMinimum(2, { approvedCount: 0, offAppCount: 0 })).toBe(2);
  });

  it('wouldOverfill: the people joining must fit next to both kinds', () => {
    const counts = { approvedCount: 3, offAppCount: 5 };
    expect(wouldOverfill(10, counts, 2)).toBe(false);
    expect(wouldOverfill(10, counts, 3)).toBe(true);
    expect(wouldOverfill(8, counts, 1)).toBe(true);
    expect(wouldOverfill(8, counts, 0)).toBe(false);
    expect(wouldOverfill(null, counts, 1000)).toBe(false);
  });
});

describe('matchesCapacity', () => {
  const at = (approved: number): Capacity => computeCapacity(limits, approved);

  it('free: everything that is not full', () => {
    expect(
      [0, 3, 4, 11, 12].map((n) => matchesCapacity(at(n), 'free')),
    ).toEqual([true, true, true, true, false]);
  });

  it('missing: only below the minimum — a subset of free', () => {
    expect(
      [0, 3, 4, 11, 12].map((n) => matchesCapacity(at(n), 'missing')),
    ).toEqual([true, true, false, false, false]);
    for (let n = 0; n <= 13; n++) {
      if (matchesCapacity(at(n), 'missing')) {
        expect(matchesCapacity(at(n), 'free')).toBe(true);
      }
    }
  });

  it('the off-app people (#556) make an event full or not missing anyone', () => {
    const event = { minParticipants: 4, maxParticipants: 6, offAppCount: 3 };
    expect(matchesCapacity(computeCapacity(event, 1), 'missing')).toBe(false);
    expect(matchesCapacity(computeCapacity(event, 3), 'free')).toBe(false);
    expect(matchesCapacity(computeCapacity(event, 2), 'free')).toBe(true);
  });
});

describe('capacityChangeProblem', () => {
  const current = {
    approvedCount: 5,
    offAppCount: 0,
    minParticipants: 3,
    maxParticipants: 8,
  };

  it('the maximum can go down to the people already approved, not below', () => {
    expect(capacityChangeProblem(current, { maxParticipants: 5 })).toBeNull();
    expect(capacityChangeProblem(current, { maxParticipants: 4 })).toBe(
      'Maximum nejde snížit pod počet přihlášených (5). Když se všichni nevejdou, napiš jim nebo někoho odeber ve správě akce.',
    );
  });

  it('max below min is refused, also when only one of them changes', () => {
    expect(capacityChangeProblem(current, { minParticipants: 9 })).toBe(
      'Maximum nesmí být menší než minimum.',
    );
    expect(
      capacityChangeProblem(current, {
        minParticipants: 2,
        maxParticipants: 6,
      }),
    ).toBeNull();
  });

  it('the maximum can be removed, and a minimum then has no maximum to be below', () => {
    expect(
      capacityChangeProblem(current, { maxParticipants: null }),
    ).toBeNull();
    expect(
      capacityChangeProblem(
        { ...current, maxParticipants: null },
        { minParticipants: 30 },
      ),
    ).toBeNull();
    expect(
      capacityChangeProblem(
        { ...current, maxParticipants: null },
        { maxParticipants: 4 },
      ),
    ).toBe(
      'Maximum nejde snížit pod počet přihlášených (5). Když se všichni nevejdou, napiš jim nebo někoho odeber ve správě akce.',
    );
  });

  it('no change to the limits is fine', () => {
    expect(capacityChangeProblem(current, {})).toBeNull();
  });
});

describe('capacityChangeProblem with people off the app (#556)', () => {
  // 3 in the app and 2 off it, of 8: 3 places free
  const current = {
    approvedCount: 3,
    offAppCount: 2,
    minParticipants: 4,
    maxParticipants: 8,
  };

  it('more off the app up to the maximum is fine', () => {
    expect(capacityChangeProblem(current, { offAppCount: 5 })).toBeNull();
    expect(capacityChangeProblem(current, { offAppCount: 0 })).toBeNull();
  });

  it('past the maximum: says how many fit next to the approved', () => {
    expect(capacityChangeProblem(current, { offAppCount: 6 })).toBe(
      'Mimo aplikaci můžeš zadat nejvýš 5, víc míst akce nemá.',
    );
  });

  it('when the approved took every place, no one more off the app', () => {
    expect(
      capacityChangeProblem(
        { ...current, approvedCount: 8, offAppCount: 0 },
        { offAppCount: 1 },
      ),
    ).toBe(
      'Místa už zabrali přihlášení z aplikace, lidi mimo aplikaci přidat nejde.',
    );
  });

  it('the maximum can go down to both kinds together, not below', () => {
    expect(capacityChangeProblem(current, { maxParticipants: 5 })).toBeNull();
    expect(capacityChangeProblem(current, { maxParticipants: 4 })).toBe(
      'Maximum nejde snížit pod počet lidí, kteří jdou (5: 3 z aplikace a 2 mimo ni). Když se všichni nevejdou, napiš jim nebo někoho odeber ve správě akce.',
    );
  });

  it('the form sends the unchanged off-app count with a lower maximum: the maximum is what is wrong', () => {
    expect(
      capacityChangeProblem(current, { maxParticipants: 4, offAppCount: 2 }),
    ).toBe(
      'Maximum nejde snížit pod počet lidí, kteří jdou (5: 3 z aplikace a 2 mimo ni). Když se všichni nevejdou, napiš jim nebo někoho odeber ve správě akce.',
    );
  });

  it('lowering the maximum and the off-app people together is checked as a whole', () => {
    expect(
      capacityChangeProblem(current, { maxParticipants: 4, offAppCount: 1 }),
    ).toBeNull();
    expect(
      capacityChangeProblem(current, { maxParticipants: 6, offAppCount: 4 }),
    ).toBe('Mimo aplikaci můžeš zadat nejvýš 3, víc míst akce nemá.');
  });

  it('without a maximum any number off the app is fine', () => {
    expect(
      capacityChangeProblem(
        { ...current, maxParticipants: null },
        { offAppCount: 400 },
      ),
    ).toBeNull();
    expect(
      capacityChangeProblem(current, {
        maxParticipants: null,
        offAppCount: 400,
      }),
    ).toBeNull();
  });
});
