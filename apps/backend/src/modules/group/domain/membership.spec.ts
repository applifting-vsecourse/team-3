import {
  decideAdminTransfer,
  decideBlock,
  decideJoin,
  decideLeave,
  decideRemoval,
  decideRequest,
  decideUnblock,
} from './membership';

const active = { status: 'active' as const, recruitingPaused: false };

describe('decideJoin', () => {
  it('a public group takes the user in at once', () => {
    expect(decideJoin({ ...active, type: 'public' }, null)).toEqual({
      kind: 'create',
      status: 'active',
    });
  });

  it('a closed group records a request', () => {
    expect(decideJoin({ ...active, type: 'closed' }, null)).toEqual({
      kind: 'create',
      status: 'pending',
    });
  });

  it('asking again changes nothing', () => {
    expect(
      decideJoin(
        { ...active, type: 'closed' },
        { role: 'member', status: 'pending' },
      ),
    ).toEqual({ kind: 'unchanged', status: 'pending' });
    expect(
      decideJoin(
        { ...active, type: 'public' },
        { role: 'admin', status: 'active' },
      ),
    ).toEqual({ kind: 'unchanged', status: 'active' });
  });

  it('a blocked user can not join again', () => {
    expect(
      decideJoin(
        { ...active, type: 'public' },
        { role: 'member', status: 'blocked' },
      ),
    ).toEqual({ kind: 'error', error: 'MEMBER_BLOCKED' });
  });

  it('nobody joins a deactivated group', () => {
    expect(
      decideJoin(
        { status: 'inactive', type: 'public', recruitingPaused: false },
        null,
      ),
    ).toEqual({ kind: 'error', error: 'GROUP_INACTIVE' });
  });

  it('a group that paused recruiting takes nobody new, either type (#606)', () => {
    for (const type of ['public', 'closed'] as const) {
      expect(
        decideJoin({ ...active, type, recruitingPaused: true }, null),
      ).toEqual({ kind: 'error', error: 'GROUP_NOT_RECRUITING' });
    }
  });

  it('while paused, members and waiting requests stay as they are (#606)', () => {
    const paused = {
      ...active,
      type: 'closed' as const,
      recruitingPaused: true,
    };
    for (const status of ['active', 'pending'] as const) {
      expect(decideJoin(paused, { role: 'member', status })).toEqual({
        kind: 'unchanged',
        status,
      });
    }
  });
});

describe('decideLeave', () => {
  it('a member and a pending request can leave', () => {
    expect(decideLeave({ role: 'member', status: 'active' }, 1)).toEqual({
      kind: 'delete',
    });
    expect(decideLeave({ role: 'member', status: 'pending' }, 1)).toEqual({
      kind: 'delete',
    });
  });

  it('the last admin can not leave', () => {
    expect(decideLeave({ role: 'admin', status: 'active' }, 1)).toEqual({
      kind: 'error',
      error: 'LAST_ADMIN',
    });
  });

  it('an admin can leave while another admin stays', () => {
    expect(decideLeave({ role: 'admin', status: 'active' }, 2)).toEqual({
      kind: 'delete',
    });
  });

  it('nobody leaves what they are not in, and a block stays', () => {
    expect(decideLeave(null, 1)).toEqual({
      kind: 'error',
      error: 'NOT_MEMBER',
    });
    expect(decideLeave({ role: 'member', status: 'blocked' }, 1)).toEqual({
      kind: 'error',
      error: 'NOT_MEMBER',
    });
  });
});

describe('decideRequest', () => {
  it('only a pending request can be approved or rejected', () => {
    expect(decideRequest({ role: 'member', status: 'pending' })).toEqual({
      kind: 'ok',
    });
    expect(decideRequest({ role: 'member', status: 'active' })).toEqual({
      kind: 'error',
      error: 'NOT_PENDING',
    });
    expect(decideRequest(null)).toEqual({
      kind: 'error',
      error: 'NOT_PENDING',
    });
  });
});

// #466: whoever wants the group kept hands it over to a member, then may leave
describe('decideAdminTransfer', () => {
  it('an active member can take the group over', () => {
    expect(
      decideAdminTransfer({ role: 'member', status: 'active' }, false),
    ).toEqual({ kind: 'ok' });
  });

  it('not a request, a block, an admin already, nobody, or oneself', () => {
    const refused = { kind: 'error', error: 'NOT_ACTIVE_MEMBER' };
    expect(
      decideAdminTransfer({ role: 'member', status: 'pending' }, false),
    ).toEqual(refused);
    expect(
      decideAdminTransfer({ role: 'member', status: 'blocked' }, false),
    ).toEqual(refused);
    expect(
      decideAdminTransfer({ role: 'admin', status: 'active' }, false),
    ).toEqual(refused);
    expect(decideAdminTransfer(null, false)).toEqual(refused);
    expect(
      decideAdminTransfer({ role: 'admin', status: 'active' }, true),
    ).toEqual(refused);
  });
});

describe('decideRemoval (#63)', () => {
  const refused = { kind: 'error', error: 'NOT_REMOVABLE' };

  it('an admin removes an active member', () => {
    expect(decideRemoval({ role: 'member', status: 'active' }, false)).toEqual({
      kind: 'ok',
    });
  });

  it.each([
    [
      'a pending request (that is rejecting)',
      { role: 'member', status: 'pending' },
    ],
    [
      'someone blocked (that is unblocking)',
      { role: 'member', status: 'blocked' },
    ],
    [
      'another admin: all admins are equal (B-054)',
      { role: 'admin', status: 'active' },
    ],
  ] as const)('not %s', (_, target) => {
    expect(decideRemoval(target, false)).toEqual(refused);
  });

  it('not someone outside the group, nor oneself', () => {
    expect(decideRemoval(null, false)).toEqual(refused);
    expect(decideRemoval({ role: 'member', status: 'active' }, true)).toEqual(
      refused,
    );
  });
});

describe('decideBlock (#63)', () => {
  const refused = { kind: 'error', error: 'NOT_BLOCKABLE' };

  it('an admin blocks an active member or an applicant', () => {
    expect(decideBlock({ role: 'member', status: 'active' }, false)).toEqual({
      kind: 'ok',
    });
    expect(decideBlock({ role: 'member', status: 'pending' }, false)).toEqual({
      kind: 'ok',
    });
  });

  it('not another admin, someone blocked already, outside the group, or oneself', () => {
    expect(decideBlock({ role: 'admin', status: 'active' }, false)).toEqual(
      refused,
    );
    expect(decideBlock({ role: 'member', status: 'blocked' }, false)).toEqual(
      refused,
    );
    expect(decideBlock(null, false)).toEqual(refused);
    expect(decideBlock({ role: 'member', status: 'active' }, true)).toEqual(
      refused,
    );
  });
});

describe('decideUnblock (#63)', () => {
  it('only someone blocked', () => {
    expect(decideUnblock({ role: 'member', status: 'blocked' })).toEqual({
      kind: 'ok',
    });
    for (const target of [
      { role: 'member', status: 'active' },
      { role: 'member', status: 'pending' },
      null,
    ] as const) {
      expect(decideUnblock(target)).toEqual({
        kind: 'error',
        error: 'NOT_BLOCKED',
      });
    }
  });
});
