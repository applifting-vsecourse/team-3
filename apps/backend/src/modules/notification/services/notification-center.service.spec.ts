import {
  NotificationCenterRepository,
  StoredNotification,
} from '@/modules/notification/repositories/notification-center.repository';
import { NotificationWaitingRepository } from '@/modules/notification/repositories/notification-waiting.repository';
import { PersonPhotoService } from '@/modules/person/services/person-photo.service';
import { NotFoundException } from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import {
  Centre,
  LIST_BATCH,
  NOTIFICATION_LIST_LIMIT,
  NotificationCenterService,
} from './notification-center.service';

const createdAt = new Date('2026-11-21T09:00:00.000Z');
const now = new Date('2026-11-21T10:00:00.000Z');

const setup = (): {
  repository: MockProxy<NotificationCenterRepository>;
  waiting: MockProxy<NotificationWaitingRepository>;
  personPhotos: MockProxy<PersonPhotoService>;
  service: NotificationCenterService;
} => {
  const repository = mock<NotificationCenterRepository>();
  const waiting = mock<NotificationWaitingRepository>();
  const personPhotos = mock<PersonPhotoService>();
  waiting.findWaiting.mockResolvedValue([]);
  repository.list.mockResolvedValue([]);
  repository.countUnread.mockResolvedValue(0);
  personPhotos.photosFor.mockResolvedValue(new Map());
  return {
    repository,
    waiting,
    personPhotos,
    service: new NotificationCenterService(repository, waiting, personPhotos),
  };
};

const signUp = (
  id: string,
  name: string,
  over: Partial<StoredNotification> = {},
): StoredNotification => ({
  id,
  type: 'participant_joined',
  targetId: 'e1',
  actorId: `u-${name}`,
  text: `${name} jde na akci „Deskovky“.`,
  createdAt,
  readAt: null,
  ...over,
});
const friend = (
  id: string,
  over: Partial<StoredNotification> = {},
): StoredNotification => ({
  id,
  type: 'friend_accepted',
  targetId: 'u7',
  actorId: null,
  text: 'Petr a ty jste teď přátelé.',
  createdAt,
  readAt: createdAt,
  ...over,
});

const textOf = ({ parts }: Centre['items'][number]): string =>
  parts.map(({ text }) => text).join('');

/** The repository over an array, as the database answers: newest first, in pieces. */
const serve = (
  repository: MockProxy<NotificationCenterRepository>,
  rows: StoredNotification[],
): void => {
  const isAfter = (
    row: StoredNotification,
    { id, createdAt: at }: { id: string; createdAt: Date },
  ): boolean => row.createdAt < at || (+row.createdAt === +at && row.id < id);
  const sorted = [...rows].sort((a, b) => (isAfter(a, b) ? 1 : -1));
  repository.findPosition.mockImplementation((_, id) =>
    Promise.resolve(sorted.find((row) => row.id === id) ?? null),
  );
  repository.list.mockImplementation((_, limit, { after, until } = {}) =>
    Promise.resolve(
      sorted
        .filter((row) => !until || row.createdAt <= until)
        .filter((row) => !after || isAfter(row, after))
        .slice(0, limit),
    ),
  );
};

/** All the pages, as „Ukázat starší“ goes through them. */
const readAll = async (
  service: NotificationCenterService,
): Promise<Centre[]> => {
  const pages = [await service.list('u1', undefined, now)];
  while (pages[pages.length - 1].hasMore) {
    const { items } = pages[pages.length - 1];
    pages.push(await service.list('u1', items[items.length - 1].id, now));
  }
  return pages;
};

describe('NotificationCenterService (#86)', () => {
  it('lists the newest with the names marked, whom they are about and where they lead', async () => {
    const { repository, personPhotos, service } = setup();
    serve(repository, [
      signUp('n2', 'Jana'),
      friend('n1'),
      friend('n0', {
        type: 'event_hidden',
        targetId: 'e9',
        text: 'Akce „Běh“ už není dostupná.',
      }),
    ]);
    repository.countUnread.mockResolvedValue(61);
    personPhotos.photosFor.mockResolvedValue(new Map([['u7', 'photo-petr']]));

    await expect(service.list('u1', undefined, now)).resolves.toEqual({
      items: [
        {
          id: 'n2',
          type: 'participant_joined',
          parts: [
            { text: 'Jana', isStrong: true },
            { text: ' jde na akci „', isStrong: false },
            { text: 'Deskovky', isStrong: true },
            { text: '“.', isStrong: false },
          ],
          // she doesn't show her photo to me
          person: { name: 'Jana', photoKey: null },
          path: '/akce/e1#ucastnici',
          createdAt,
          unreadIds: ['n2'],
        },
        {
          id: 'n1',
          type: 'friend_accepted',
          parts: [
            { text: 'Petr', isStrong: true },
            { text: ' a ty jste teď přátelé.', isStrong: false },
          ],
          person: { name: 'Petr', photoKey: 'photo-petr' },
          path: '/uzivatele/u7',
          createdAt,
          unreadIds: [],
        },
        expect.objectContaining({ id: 'n0', person: null, path: null }),
      ],
      unreadCount: 61,
      hasMore: false,
      waiting: [],
      waitingUnreadCount: 0,
    });
    expect(personPhotos.photosFor).toHaveBeenCalledWith('u1', ['u-Jana', 'u7']);
  });

  it('puts the same together, with all the unread of the row (#794)', async () => {
    const { repository, service } = setup();
    serve(repository, [
      signUp('n4', 'Martin'),
      friend('n3'),
      signUp('n2', 'Jana', { readAt: createdAt }),
      signUp('n1', 'Petr'),
    ]);

    const { items } = await service.list('u1', undefined, now);

    expect(items.map(textOf)).toEqual([
      'Martin a další 2 jdou na akci „Deskovky“.',
      'Petr a ty jste teď přátelé.',
    ]);
    expect(items[0].unreadIds).toEqual(['n4', 'n1']);
  });

  describe('„Čeká na tebe“ and the bell (N13, #596)', () => {
    const ask = (
      id: string,
      name: string,
      readAt: Date | null = null,
    ): StoredNotification =>
      signUp(id, name, {
        type: 'request_received',
        text: `${name} se chce zúčastnit akce „Deskovky“.`,
        readAt,
      });
    const asks = [ask('n9', 'Petr'), ask('n4', 'Eva', createdAt)];

    it('has each on its own, out of the rest, and counts the unread of them', async () => {
      const { repository, waiting, service } = setup();
      // decided already: news now
      const decided = [ask('n3', 'Jana'), ask('n2', 'Tom')];
      serve(repository, [...asks, ...decided]);
      repository.countUnread.mockResolvedValue(4);
      waiting.findWaiting.mockResolvedValue(asks);

      const centre = await service.list('u1', undefined, now);

      expect(waiting.findWaiting).toHaveBeenCalledWith('u1', now);
      expect(centre.waiting.map(textOf)).toEqual([
        'Petr se chce zúčastnit akce „Deskovky“.',
        'Eva se chce zúčastnit akce „Deskovky“.',
      ]);
      expect(centre.waiting[0].path).toBe('/akce/e1#zadosti');
      expect(centre.items.map(textOf)).toEqual([
        'Jana a Tom se chtějí zúčastnit akce „Deskovky“.',
      ]);
      expect(centre.waitingUnreadCount).toBe(1);
      // „Označit vše“ still sees every unread
      expect(centre.unreadCount).toBe(4);
    });

    it('a page of the history leaves them out too, and doesn’t send them again', async () => {
      const { repository, waiting, service } = setup();
      const last = friend('n1', { targetId: 'u8' });
      serve(repository, [friend('n99'), ...asks, last]);
      waiting.findWaiting.mockResolvedValue(asks);

      const page = await service.list('u1', 'n99', now);

      expect(page.items.map(({ id }) => id)).toEqual(['n1']);
      expect(page.waiting).toEqual([]);
      expect(page.waitingUnreadCount).toBe(0);
    });

    it('the bell counts only the unread that still wait; „Označit vše“ all unread', async () => {
      const { repository, waiting, service } = setup();
      repository.countUnread.mockResolvedValue(4);
      waiting.findWaiting.mockResolvedValue(asks);

      await expect(service.bellCounts('u1', now)).resolves.toEqual({
        waitingUnread: 1,
        unread: 4,
      });
    });
  });

  describe('pages (#596, #794)', () => {
    const at = (day: number, minute = 0): Date =>
      new Date(Date.UTC(2026, 10, day, 10, minute));
    const id = (n: number): string => `n${String(n).padStart(4, '0')}`;

    it('has 20 rows; exactly 20 are the end', async () => {
      const { repository, service } = setup();
      const rows = Array.from({ length: NOTIFICATION_LIST_LIMIT + 1 }, (_, i) =>
        friend(id(i), { targetId: `u${i}` }),
      );
      serve(repository, rows);
      const centre = await service.list('u1', undefined, now);
      expect(NOTIFICATION_LIST_LIMIT).toBe(20);
      expect(centre.items).toHaveLength(20);
      expect(centre.hasMore).toBe(true);

      serve(repository, rows.slice(1));
      expect((await service.list('u1', undefined, now)).hasMore).toBe(false);
    });

    it('shows everything exactly once, a merged row whole, however long the days are', async () => {
      const { repository, service } = setup();
      // four days; on each, sign-ups to two events among 15 other things, more than one batch
      const rows = [18, 19, 20, 21].flatMap((day, d) =>
        Array.from({ length: LIST_BATCH - 10 }, (_, i) => {
          const key = id(d * 1000 + i);
          const over = { createdAt: at(day, i % 60) };
          return i % 6 === 0
            ? friend(key, { ...over, targetId: `u${i}` })
            : signUp(key, `Host ${i}`, { ...over, targetId: `e${i % 2}` });
        }),
      );
      serve(repository, rows);

      const pages = await readAll(service);
      const shown = pages.flatMap(({ items }) => items);

      expect(pages.length).toBeGreaterThan(2);
      expect(new Set(shown.map((item) => item.id)).size).toBe(shown.length);
      // 15 friends and one row for each event a day
      expect(shown).toHaveLength(4 * (15 + 2));
      expect(shown.flatMap(({ unreadIds }) => unreadIds)).toHaveLength(
        rows.filter((row) => row.readAt === null).length,
      );
    });

    it('a row that grew meanwhile doesn’t bring back the ones shown above it', async () => {
      const { repository, service } = setup();
      const rows = Array.from({ length: 30 }, (_, i) =>
        friend(id(i), { targetId: `u${i}`, createdAt: at(20, i) }),
      );
      const late = signUp('m1', 'Petr', { createdAt: at(20, 5) });
      serve(repository, [...rows, late]);
      const first = await service.list('u1', undefined, now);
      // somebody else signs up between the pages: that row is new and stands at the top
      const newer = signUp('m2', 'Jana', { createdAt: at(20, 40) });
      serve(repository, [...rows, late, newer]);

      const second = await service.list('u1', first.items[19].id, now);

      const before = new Set(first.items.map((item) => item.id));
      expect(second.items.some((item) => before.has(item.id))).toBe(false);
      expect(second.items.map(textOf).join()).not.toContain('Petr jde');
    });

    it('after one that is gone or somebody else’s there is nothing', async () => {
      const { repository, service } = setup();
      repository.findPosition.mockResolvedValue(null);

      const page = await service.list('u1', 'other', now);

      expect(page.items).toEqual([]);
      expect(page.hasMore).toBe(false);
      expect(repository.list).not.toHaveBeenCalled();
    });
  });

  it('marks the user’s own as read', async () => {
    const { repository, service } = setup();
    repository.markRead.mockResolvedValue(true);

    await expect(
      service.markRead('u1', ['n1', 'n2'], now),
    ).resolves.toBeUndefined();
    expect(repository.markRead).toHaveBeenCalledWith('u1', ['n1', 'n2'], now);
  });

  it('one that isn’t the user’s is 404, never „forbidden“: it doesn’t confirm it exists', async () => {
    const { repository, service } = setup();
    repository.markRead.mockResolvedValue(false);

    const error = await service.markRead('u2', ['n1']).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toMatchObject({
      code: 'NOTIFICATION_NOT_FOUND',
    });
  });

  it('marks all of the user’s as read', async () => {
    const { repository, service } = setup();
    repository.markAllRead.mockResolvedValue(3);

    await expect(service.markAllRead('u1')).resolves.toBe(3);
    expect(repository.markAllRead).toHaveBeenCalledWith('u1', expect.any(Date));
  });
});

describe('e-mail settings (PO-13)', () => {
  const all = {
    emailReminders: true,
    emailEventUpdates: true,
    emailRequests: true,
    emailMessages: true,
    emailRecommendations: true,
  };

  it('reads the user’s switches; the defaults when the user is gone, paid promotions off', async () => {
    const { repository, service } = setup();
    repository.findEmailPreferences.mockResolvedValueOnce({
      ...all,
      emailRequests: false,
    });
    await expect(service.emailPreferences('u1')).resolves.toEqual({
      ...all,
      emailRequests: false,
    });
    repository.findEmailPreferences.mockResolvedValueOnce(null);
    await expect(service.emailPreferences('u1')).resolves.toEqual({
      ...all,
      emailRecommendations: false,
    });
  });

  it('changes only the switches sent, nothing else from the body', async () => {
    const { repository, service } = setup();
    repository.updateEmailPreferences.mockResolvedValue(all);
    await service.updateEmailPreferences('u1', {
      emailMessages: false,
      emailReminders: undefined,
      ...({ role: 'superadmin', emailVerified: true } as object),
    });
    expect(repository.updateEmailPreferences).toHaveBeenCalledWith('u1', {
      emailMessages: false,
    });
  });
});
