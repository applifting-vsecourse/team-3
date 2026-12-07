import {
  canRevert,
  decideRevert,
  historyCsv,
  historyWhere,
} from '@/modules/admin/domain/moderation-history';

const now = new Date('2026-12-06T12:00:00.000Z');
const params = { filter: 'all', period: 'all', q: '' } as const;

describe('historyWhere (#71, Figma S-01h)', () => {
  it('everything but what a block deactivated with it', () => {
    expect(historyWhere(params, now, [])).toEqual({ parentId: null });
  });

  it('the chips: by target, dismissed, reverted', () => {
    expect(historyWhere({ ...params, filter: 'rating' }, now, [])).toEqual({
      parentId: null,
      targetType: { in: ['rating', 'participant_rating'] },
    });
    expect(historyWhere({ ...params, filter: 'dismissed' }, now, [])).toEqual({
      parentId: null,
      type: 'dismiss_reports',
    });
    expect(historyWhere({ ...params, filter: 'reverted' }, now, [])).toEqual({
      parentId: null,
      revertedAt: { not: null },
    });
  });

  it('a period counts back from now', () => {
    expect(historyWhere({ ...params, period: '7d' }, now, [])).toEqual({
      parentId: null,
      createdAt: { gte: new Date('2026-11-29T12:00:00.000Z') },
    });
  });

  it('the search: the reason, the admin, the targets whose name matched', () => {
    expect(historyWhere({ ...params, q: ' spam ' }, now, ['e1'])).toEqual({
      parentId: null,
      OR: [
        { reason: { contains: 'spam', mode: 'insensitive' } },
        { admin: { name: { contains: 'spam', mode: 'insensitive' } } },
        { targetId: { in: ['e1'] } },
      ],
    });
  });
});

describe('decideRevert (B-063)', () => {
  const action = { revertedAt: null, parentId: null };

  it('a block, a deactivation and a deleted rating go back', () => {
    expect(decideRevert({ ...action, type: 'block_user' })).toEqual({
      ok: true,
      plan: 'unblock',
    });
    expect(decideRevert({ ...action, type: 'hide_event' })).toEqual({
      ok: true,
      plan: 'unhide',
    });
    expect(decideRevert({ ...action, type: 'delete_rating' })).toEqual({
      ok: true,
      plan: 'restore-rating',
    });
  });

  it('not twice, not a dismissal, not what a block did with it', () => {
    expect(
      decideRevert({ ...action, type: 'block_user', revertedAt: now }),
    ).toEqual({ ok: false, refusal: 'ALREADY_REVERTED' });
    expect(decideRevert({ ...action, type: 'dismiss_reports' })).toEqual({
      ok: false,
      refusal: 'NOT_REVERTIBLE',
    });
    expect(canRevert({ ...action, type: 'hide_event', parentId: 'b1' })).toBe(
      false,
    );
  });
});

describe('historyCsv', () => {
  it('a BOM, semicolons, quoted where needed, Prague time', () => {
    const csv = historyCsv([
      {
        at: new Date('2026-11-28T08:14:00.000Z'),
        by: 'Hana Kovářová',
        type: 'block_user',
        targetType: 'user',
        targetLabel: 'Karel Svoboda',
        reason: 'Výhrůžky; „opakovaně“',
        reportCount: 2,
        revertedAt: null,
      },
      {
        at: new Date('2026-11-20T17:00:00.000Z'),
        by: 'Hana Kovářová',
        type: 'dismiss_reports',
        targetType: 'event',
        targetLabel: null,
        reason: 'Řekl "nic"',
        reportCount: 1,
        revertedAt: new Date('2026-11-20T17:06:00.000Z'),
      },
    ]);

    const lines = csv.split('\r\n');
    expect(lines[0]).toBe(
      String.fromCharCode(0xfeff) +
        'Kdy;Kdo;Zásah;Typ cíle;Cíl;Důvod;Nahlášení;Stav',
    );
    expect(lines[1]).toBe(
      '28. 11. 2026 9:14;Hana Kovářová;Blokace uživatele;Uživatel;Karel Svoboda;"Výhrůžky; „opakovaně“";2;Platí',
    );
    expect(lines[2]).toBe(
      '20. 11. 2026 18:00;Hana Kovářová;Zamítnutí nahlášení;Akce;–;"Řekl ""nic""";1;Vráceno 20. 11. 2026 18:06',
    );
  });
  it('a cell that starts like a formula is text: Excel never runs it (review #701)', () => {
    const csv = historyCsv([
      {
        at: new Date('2026-11-28T08:14:00.000Z'),
        by: '@admin',
        type: 'hide_event',
        targetType: 'event',
        targetLabel: '=HYPERLINK("https://x.test";"Klikni")',
        reason: '+420 777 123 456',
        reportCount: 1,
        revertedAt: null,
      },
    ]);

    expect(csv.split('\r\n')[1]).toBe(
      `28. 11. 2026 9:14;'@admin;Deaktivace akce;Akce;"'=HYPERLINK(""https://x.test"";""Klikni"")";'+420 777 123 456;1;Platí`,
    );
  });
});
