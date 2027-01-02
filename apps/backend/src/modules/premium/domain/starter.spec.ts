import { STARTER_MEMBERS_ONLY_EVENTS, starterMembersOnlyLeft } from './starter';

describe('starterMembersOnlyLeft', () => {
  it('counts down from the starter number and stops at zero', () => {
    expect(starterMembersOnlyLeft(0)).toBe(STARTER_MEMBERS_ONLY_EVENTS);
    expect(starterMembersOnlyLeft(1)).toBe(STARTER_MEMBERS_ONLY_EVENTS - 1);
    expect(starterMembersOnlyLeft(STARTER_MEMBERS_ONLY_EVENTS)).toBe(0);
    // the PO lowering the number later never makes it negative
    expect(starterMembersOnlyLeft(STARTER_MEMBERS_ONLY_EVENTS + 1)).toBe(0);
  });
});
