import { NotificationCenterRepository } from '@/modules/notification/repositories/notification-center.repository';
import { NotificationWaitingRepository } from '@/modules/notification/repositories/notification-waiting.repository';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { NotFoundException } from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import {
  NOTIFICATION_LIST_LIMIT,
  NotificationCenterService,
} from './notification-center.service';

const createdAt = new Date('2026-11-21T09:00:00.000Z');

const setup = (): {
  repository: MockProxy<NotificationCenterRepository>;
  waiting: MockProxy<NotificationWaitingRepository>;
  personNames: MockProxy<PersonNameService>;
  service: NotificationCenterService;
} => {
  const repository = mock<NotificationCenterRepository>();
  const waiting = mock<NotificationWaitingRepository>();
  const personNames = mock<PersonNameService>();
  waiting.findWaiting.mockResolvedValue([]);
  personNames.closeTo.mockResolvedValue(new Set(['u1']));
  return {
    repository,
    waiting,
    personNames,
    service: new NotificationCenterService(repository, waiting, personNames),
  };
};

describe('NotificationCenterService (#86)', () => {
  it('lists the newest 50 with where each leads, and all the unread', async () => {
    const { repository, service } = setup();
    repository.list.mockResolvedValue([
      {
        id: 'n2',
        type: 'request_received',
        targetId: 'e1',
        text: 'Jana se chce zúčastnit akce „Deskovky“.',
        createdAt,
        readAt: null,
      },
      {
        id: 'n1',
        type: 'friend_accepted',
        targetId: 'u7',
        text: 'Petr a ty jste teď přátelé.',
        createdAt,
        readAt: createdAt,
      },
    ]);
    repository.countUnread.mockResolvedValue(61);

    const centre = await service.list('u1');

    // one more than shown, to learn whether a next page exists
    expect(repository.list).toHaveBeenCalledWith(
      'u1',
      NOTIFICATION_LIST_LIMIT + 1,
      undefined,
    );
    expect(NOTIFICATION_LIST_LIMIT).toBe(50);
    expect(centre).toEqual({
      items: [
        {
          id: 'n2',
          type: 'request_received',
          text: 'Jana se chce zúčastnit akce „Deskovky“.',
          path: '/akce/e1#zadosti',
          createdAt,
          readAt: null,
        },
        {
          id: 'n1',
          type: 'friend_accepted',
          text: 'Petr a ty jste teď přátelé.',
          path: '/uzivatele/u7',
          createdAt,
          readAt: createdAt,
        },
      ],
      unreadCount: 61,
      hasMore: false,
      waiting: [],
      waitingUnreadCount: 0,
    });
  });

  describe('„Čeká na tebe“ and the bell (N13, #596)', () => {
    const now = new Date('2026-11-21T10:00:00.000Z');
    const asks = [
      {
        id: 'n9',
        type: 'friend_request' as const,
        targetId: 'u7',
        text: 'Petr Malý ti posílá žádost o přátelství.',
        createdAt,
        readAt: null,
        decision: {
          kind: 'friend' as const,
          targetId: 'u7',
          userId: 'u7',
          person: { id: 'u7', nickname: 'Petr M.', name: 'Petr Malý' },
          recruitingPaused: false,
        },
      },
      {
        id: 'n4',
        type: 'request_received' as const,
        targetId: 'e1',
        text: 'Eva se chce zúčastnit akce „Deskovky“.',
        createdAt,
        readAt: createdAt,
        decision: {
          kind: 'event' as const,
          targetId: 'e1',
          userId: 'u8',
          person: { id: 'u8', nickname: 'Eva K.', name: 'Eva Krátká' },
          recruitingPaused: false,
        },
      },
      {
        id: 'n3',
        type: 'request_received' as const,
        targetId: 'e1',
        text: 'Jana se chce zúčastnit akce „Deskovky“.',
        createdAt,
        readAt: createdAt,
        decision: null,
      },
    ];

    it('lists what still waits, where each leads, and counts the unread of them', async () => {
      const { repository, waiting, personNames, service } = setup();
      repository.list.mockResolvedValue([]);
      repository.countUnread.mockResolvedValue(4);
      waiting.findWaiting.mockResolvedValue(asks);
      // who asks to my event is close to me; who asks for friendship not yet (#346)
      personNames.closeTo.mockResolvedValue(new Set(['u1', 'u8']));

      const centre = await service.list('u1', undefined, now);

      expect(waiting.findWaiting).toHaveBeenCalledWith('u1', now);
      expect(centre.waiting.map((item) => item.path)).toEqual([
        '/profil/pratele?tab=zadosti',
        '/akce/e1#zadosti',
        '/akce/e1#zadosti',
      ]);
      expect(personNames.closeTo).toHaveBeenCalledWith('u1', ['u7', 'u8']);
      // the row's buttons know whose request they decide (N13), named as I may see them
      expect(centre.waiting[0].decision).toEqual({
        kind: 'friend',
        targetId: 'u7',
        person: { id: 'u7', nickname: 'Petr M.', fullName: null },
        recruitingPaused: false,
      });
      expect(centre.waiting[1].decision?.person).toEqual({
        id: 'u8',
        nickname: 'Eva K.',
        fullName: 'Eva Krátká',
      });
      expect(centre.waiting[0]).not.toHaveProperty('targetId');
      expect(centre.waiting[2].decision).toBeNull();
      expect(centre.waitingUnreadCount).toBe(1);
      // „Označit vše“ still sees every unread
      expect(centre.unreadCount).toBe(4);
    });

    it('a page of the history doesn’t look for them again (review #703)', async () => {
      const { repository, waiting, service } = setup();
      repository.list.mockResolvedValue([]);
      repository.countUnread.mockResolvedValue(4);

      const page = await service.list('u1', 'n50', now);

      expect(waiting.findWaiting).not.toHaveBeenCalled();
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
      // only counted: who asked and the paused groups aren't read every minute (review #705)
      expect(waiting.findWaiting).toHaveBeenCalledWith('u1', now, {
        withDecisions: false,
      });
    });
  });

  describe('the history (#596)', () => {
    const row = (id: string): never =>
      ({
        id,
        type: 'friend_accepted',
        targetId: 'u7',
        text: 'Petr a ty jste teď přátelé.',
        createdAt,
        readAt: createdAt,
      }) as never;

    it('with 51 rows there is a next page, and only 50 are shown', async () => {
      const { repository, service } = setup();
      repository.list.mockResolvedValue(
        Array.from({ length: NOTIFICATION_LIST_LIMIT + 1 }, (_, i) =>
          row(`n${i}`),
        ),
      );
      repository.countUnread.mockResolvedValue(0);

      const centre = await service.list('u1');

      expect(centre.items).toHaveLength(NOTIFICATION_LIST_LIMIT);
      expect(centre.items[NOTIFICATION_LIST_LIMIT - 1].id).toBe(
        `n${NOTIFICATION_LIST_LIMIT - 1}`,
      );
      expect(centre.hasMore).toBe(true);
    });

    it('asks for the page after the one given, and exactly 50 rows is the end', async () => {
      const { repository, service } = setup();
      repository.list.mockResolvedValue(
        Array.from({ length: NOTIFICATION_LIST_LIMIT }, (_, i) => row(`n${i}`)),
      );
      repository.countUnread.mockResolvedValue(0);

      const centre = await service.list('u1', 'n49');

      expect(repository.list).toHaveBeenCalledWith(
        'u1',
        NOTIFICATION_LIST_LIMIT + 1,
        'n49',
      );
      expect(centre.hasMore).toBe(false);
    });
  });

  it('marks the user’s own as read', async () => {
    const { repository, service } = setup();
    repository.markRead.mockResolvedValue(true);
    const now = new Date('2026-11-21T10:00:00.000Z');

    await expect(service.markRead('u1', 'n1', now)).resolves.toBeUndefined();
    expect(repository.markRead).toHaveBeenCalledWith('u1', 'n1', now);
  });

  it('one that isn’t the user’s is 404, never „forbidden“: it doesn’t confirm it exists', async () => {
    const { repository, service } = setup();
    repository.markRead.mockResolvedValue(false);

    const error = await service.markRead('u2', 'n1').catch((e: unknown) => e);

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
    emailRecap: true,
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
