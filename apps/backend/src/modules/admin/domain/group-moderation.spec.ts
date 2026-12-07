import {
  decideHideGroup,
  decideUnhideGroup,
  groupHiddenEmail,
} from './group-moderation';

describe('decideHideGroup (#71)', () => {
  it('only an active group', () => {
    expect(decideHideGroup('active')).toEqual({ ok: true });
    expect(decideHideGroup('hidden')).toEqual({
      ok: false,
      refusal: 'GROUP_ALREADY_HIDDEN',
    });
    // its admin's own deactivation stays as it is
    expect(decideHideGroup('inactive')).toEqual({
      ok: false,
      refusal: 'GROUP_INACTIVE',
    });
  });
});

describe('decideUnhideGroup (#71)', () => {
  it('only a group the superadmin deactivated', () => {
    expect(decideUnhideGroup('hidden', true)).toEqual({ ok: true });
    expect(decideUnhideGroup('active', true)).toEqual({
      ok: false,
      refusal: 'GROUP_NOT_HIDDEN',
    });
    expect(decideUnhideGroup('inactive', true)).toEqual({
      ok: false,
      refusal: 'GROUP_NOT_HIDDEN',
    });
  });

  it('not a group left without an admin: nobody would run it (review #706)', () => {
    expect(decideUnhideGroup('hidden', false)).toEqual({
      ok: false,
      refusal: 'GROUP_WITHOUT_ADMIN',
    });
  });
});

describe('groupHiddenEmail (#71)', () => {
  const input = {
    groupName: 'Běžci z Letné',
    reason: 'Skupina prodává doplňky stravy.',
    upcomingCount: 2,
    frontendUrl: 'https://hobbyhub.test',
  };

  it('tells the admins why and that the upcoming events are hidden', () => {
    const { subject, email } = groupHiddenEmail(input);

    expect(subject).toBe('Skupina deaktivovaná správcem: Běžci z Letné');
    expect(email.quote).toEqual({
      label: 'Důvod',
      text: 'Skupina prodává doplňky stravy.',
    });
    expect(email.paragraphs).toContain(
      'Její nadcházející akce jsou skryté, ostatní je nevidí.',
    );
    // the group is the superadmin's only: no link to it
    expect(email.action?.url).toBe('https://hobbyhub.test/');
  });

  it('says nothing of events when it has none upcoming', () => {
    const { email } = groupHiddenEmail({ ...input, upcomingCount: 0 });

    expect(email.paragraphs).toHaveLength(1);
  });
});
