import { canManageEvent, EventViewer, viewerRoleOf } from './event-viewer';

const viewer = (
  overrides: Partial<NonNullable<EventViewer>> = {},
): EventViewer => ({
  isOrganizer: false,
  participation: null,
  isGroupMember: false,
  isGroupAdmin: false,
  ...overrides,
});

describe('canManageEvent (B-055)', () => {
  it('a visitor does not', () => {
    expect(canManageEvent(null)).toBe(false);
  });

  it('the organizer does', () => {
    expect(canManageEvent(viewer({ isOrganizer: true }))).toBe(true);
  });

  it("an admin of the event's group does, though someone else created it", () => {
    expect(
      canManageEvent(viewer({ isGroupMember: true, isGroupAdmin: true })),
    ).toBe(true);
  });

  it('a regular member of the group does not', () => {
    expect(canManageEvent(viewer({ isGroupMember: true }))).toBe(false);
  });

  it('an approved participant does not', () => {
    expect(canManageEvent(viewer({ participation: 'approved' }))).toBe(false);
  });
});

describe('viewerRoleOf (QA-06)', () => {
  it('the organizer is the organizer whatever their participation', () => {
    expect(viewerRoleOf(true, null)).toBe('organizer');
    expect(viewerRoleOf(true, 'approved')).toBe('organizer');
  });

  it('an approved place and a waiting request show', () => {
    expect(viewerRoleOf(false, 'approved')).toBe('approved');
    expect(viewerRoleOf(false, 'pending')).toBe('pending');
  });

  it('nothing, a rejected or a removed participation is no role', () => {
    expect(viewerRoleOf(false, null)).toBeNull();
    expect(viewerRoleOf(false, undefined)).toBeNull();
    expect(viewerRoleOf(false, 'rejected')).toBeNull();
    expect(viewerRoleOf(false, 'removed')).toBeNull();
  });
});
