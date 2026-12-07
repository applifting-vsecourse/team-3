import type { FriendshipRow } from '@/modules/friendship/domain/friendship';
import { FriendshipRepository } from '@/modules/friendship/repositories/friendship.repository';
import { FriendRequestLimitRepository } from '@/modules/friendship/repositories/request-limit.repository';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { PersonRepository } from '@/modules/person/repositories/person.repository';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { PremiumService } from '@/modules/premium/services/premium.service';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { mock, type MockProxy } from 'jest-mock-extended';
import { FriendshipService } from './friendship.service';

const A = 'user-a';
const B = 'user-b';
const now = new Date('2026-11-19T10:00:00.000Z');
const fromAtoB = (status: FriendshipRow['status']): FriendshipRow => ({
  requesterId: A,
  addresseeId: B,
  status,
});

// 11:00 in Prague; the day started at 23:00 UTC the evening before
const pragueMidnight = new Date('2026-11-18T23:00:00.000Z');

const setup = (): {
  repository: MockProxy<FriendshipRepository>;
  notifications: MockProxy<NotificationService>;
  limits: MockProxy<FriendRequestLimitRepository>;
  premium: MockProxy<PremiumService>;
  service: FriendshipService;
} => {
  const repository = mock<FriendshipRepository>();
  repository.isAvailable.mockResolvedValue(true);
  repository.findPair.mockResolvedValue(null);
  const notifications = mock<NotificationService>();
  const limits = mock<FriendRequestLimitRepository>();
  limits.limited.mockResolvedValue('written');
  const premium = mock<PremiumService>();
  // #346: who is close besides friends, for the requests' full names
  const people = mock<PersonRepository>();
  people.closeAmong.mockResolvedValue(new Set());
  premium.planOf.mockResolvedValue('free');
  return {
    repository,
    notifications,
    limits,
    premium,
    service: new FriendshipService(
      repository,
      notifications,
      limits,
      premium,
      new PersonNameService(people),
    ),
  };
};

const code = async (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => 'resolved',
    (error: { getResponse: () => { code: string } }) =>
      error.getResponse().code,
  );

describe('FriendshipService.request („Přidat do přátel“, #307)', () => {
  it('sends a new request, under the daily limit from Prague midnight', async () => {
    const { limits, service } = setup();

    await expect(service.request(A, B, now)).resolves.toBe('outgoing');
    expect(limits.limited).toHaveBeenCalledWith(
      A,
      B,
      'create',
      pragueMidnight,
      now,
      'free',
      undefined,
    );
  });

  it('accepts when the other already asks me', async () => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));
    repository.accept.mockResolvedValue(true);

    await expect(service.request(B, A, now)).resolves.toBe('friends');
    expect(repository.accept).toHaveBeenCalledWith(B, A, now);
  });

  it('from Najdi parťáka Free has the deck’s quota of 3 while the paid plans are on (#354)', async () => {
    const { limits, premium, service } = setup();
    Object.defineProperty(premium, 'isEnabled', { get: () => true });

    await service.request(A, B, now, { source: 'deck' });
    expect(limits.limited).toHaveBeenCalledWith(
      A,
      B,
      'create',
      pragueMidnight,
      now,
      'free',
      { quota: 3 },
    );

    premium.planOf.mockResolvedValue('plus');
    await service.request(A, B, now, { source: 'deck' });
    expect(limits.limited).toHaveBeenLastCalledWith(
      A,
      B,
      'create',
      pragueMidnight,
      now,
      'plus',
      { quota: null },
    );
  });

  it('from Najdi parťáka with the paid plans off there is no quota, only the spam limit', async () => {
    const { limits, premium, service } = setup();
    Object.defineProperty(premium, 'isEnabled', { get: () => false });

    await service.request(A, B, now, { source: 'deck' });
    expect(limits.limited).toHaveBeenCalledWith(
      A,
      B,
      'create',
      pragueMidnight,
      now,
      'free',
      { quota: null },
    );
  });

  it('the deck’s limit shows the quota: 2 left of 3 after one add from the deck', async () => {
    const { limits, premium, service } = setup();
    Object.defineProperty(premium, 'isEnabled', { get: () => true });
    limits.sentSince.mockResolvedValueOnce(4).mockResolvedValueOnce(1);

    await expect(service.requestLimit(A, now, 'deck')).resolves.toMatchObject({
      left: 2,
      perDay: 3,
      plan: 'free',
    });
    expect(limits.sentSince).toHaveBeenLastCalledWith(
      A,
      pragueMidnight,
      undefined,
      true,
    );
  });

  it('the one who rejected asks themselves', async () => {
    const { repository, limits, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('rejected'));

    await expect(service.request(B, A, now)).resolves.toBe('outgoing');
    expect(limits.limited).toHaveBeenCalledWith(
      B,
      A,
      'resend',
      pragueMidnight,
      now,
      'free',
      undefined,
    );
  });

  it('both asking at once: the second one becomes an acceptance', async () => {
    const { repository, limits, service } = setup();
    // nothing when B read, but A's request was saved before B's
    repository.findPair
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(fromAtoB('pending'));
    limits.limited.mockResolvedValue('unchanged');
    repository.accept.mockResolvedValue(true);

    await expect(service.request(B, A, now)).resolves.toBe('friends');
  });

  it('a person who can’t be asked: 404 as a missing profile', async () => {
    const { repository, limits, service } = setup();
    repository.isAvailable.mockResolvedValue(false);

    await expect(service.request(A, B, now)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await code(service.request(A, B, now))).toBe('USER_NOT_FOUND');
    expect(limits.limited).not.toHaveBeenCalled();
  });

  it('over the day’s limit: 429 FRIEND_REQUEST_DAILY_LIMIT, nobody is told', async () => {
    const { limits, notifications, service } = setup();
    limits.limited.mockResolvedValue('limit');

    const error = await service
      .request(A, B, now)
      .catch((caught: unknown) => caught);

    expect((error as HttpException).getStatus()).toBe(429);
    expect(await code(service.request(A, B, now))).toBe(
      'FRIEND_REQUEST_DAILY_LIMIT',
    );
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('accepting the other’s request is never limited', async () => {
    const { repository, limits, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));
    repository.accept.mockResolvedValue(true);
    limits.limited.mockResolvedValue('limit');

    await expect(service.request(B, A, now)).resolves.toBe('friends');
    expect(limits.limited).not.toHaveBeenCalled();
  });

  it('says where today’s limit stands: left, of how many, until the next Prague midnight (#473)', async () => {
    const { limits, service } = setup();
    limits.sentSince.mockResolvedValue(15);

    await expect(service.requestLimit(A, now)).resolves.toEqual({
      left: 5,
      perDay: 20,
      resetsAt: '2026-11-19T23:00:00.000Z',
      plan: 'free',
    });
    expect(limits.sentSince).toHaveBeenCalledWith(A, pragueMidnight);
  });

  it('Plus raises the limit to 50 a day, from the user’s real plan (#354, #473)', async () => {
    const { limits, premium, service } = setup();
    premium.planOf.mockResolvedValue('plus');
    limits.sentSince.mockResolvedValue(25);

    await expect(service.requestLimit(A, now)).resolves.toMatchObject({
      left: 25,
      perDay: 50,
      plan: 'plus',
    });
    expect(premium.planOf).toHaveBeenCalledWith(A, now);

    await service.request(A, B, now);
    expect(limits.limited).toHaveBeenCalledWith(
      A,
      B,
      'create',
      pragueMidnight,
      now,
      'plus',
      undefined,
    );
  });

  it('mutual friends: how many per person, null below two (#473)', async () => {
    const { repository, service } = setup();
    repository.mutualFriendships.mockResolvedValue({
      myFriendIds: ['f1', 'f2'],
      pairs: [
        { requesterId: 'f1', addresseeId: 'p' },
        { requesterId: 'f2', addresseeId: 'p' },
        { requesterId: 'q', addresseeId: 'f1' },
      ],
    });

    await expect(
      service.mutualFriendsCounts(A, ['p', 'q', 'r']),
    ).resolves.toEqual(
      new Map([
        ['p', 2],
        ['q', null],
        ['r', null],
      ]),
    );
    expect(repository.mutualFriendships).toHaveBeenCalledWith(A, [
      'p',
      'q',
      'r',
    ]);
  });

  it('not myself', async () => {
    const { service } = setup();

    await expect(service.request(A, A, now)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it.each([
    ['already friends', fromAtoB('accepted'), 'ALREADY_FRIENDS'],
    ['my request waits', fromAtoB('pending'), 'ALREADY_REQUESTED'],
    ['silently rejected', fromAtoB('rejected'), 'ALREADY_REQUESTED'],
  ] as const)('refuses when %s', async (_case, row, expected) => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(row);

    await expect(service.request(A, B, now)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(await code(service.request(A, B, now))).toBe(expected);
  });
});

describe('FriendshipService: upozornění (#86)', () => {
  it('a new request tells the one asked', async () => {
    const { notifications, service } = setup();

    await service.request(A, B, now);

    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'friend-request',
      fromId: A,
      toId: B,
    });
  });

  it('accepting the other’s request tells the one who asked', async () => {
    const { repository, notifications, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));
    repository.accept.mockResolvedValue(true);

    await service.request(B, A, now);

    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'friend-accepted',
      fromId: B,
      toId: A,
    });
  });

  it('a write that didn’t happen tells nobody', async () => {
    const { repository, limits, notifications, service } = setup();
    limits.limited.mockResolvedValue('unchanged');
    repository.findPair
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(fromAtoB('accepted'))
      .mockResolvedValue(fromAtoB('accepted'));

    await service.request(B, A, now).catch(() => undefined);

    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('rejecting and removing stay silent', async () => {
    const { repository, notifications, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));
    repository.reject.mockResolvedValue(true);
    repository.remove.mockResolvedValue(true);

    await service.reject(B, A);
    await service.remove(A, B);

    expect(notifications.notify).not.toHaveBeenCalled();
  });
});

describe('FriendshipService.reject („Odmítnout“)', () => {
  it('quietly rejects the request waiting for me', async () => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));
    repository.reject.mockResolvedValue(true);

    await expect(service.reject(B, A)).resolves.toBe('none');
    expect(repository.reject).toHaveBeenCalledWith(B, A);
  });

  it('nothing to reject: my own request', async () => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));

    expect(await code(service.reject(A, B))).toBe('NO_REQUEST');
    expect(repository.reject).not.toHaveBeenCalled();
  });

  it('withdrawn meanwhile: nothing to reject any more', async () => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));
    repository.reject.mockResolvedValue(false);

    expect(await code(service.reject(B, A))).toBe('NO_REQUEST');
  });
});

describe('FriendshipService.remove („Zrušit žádost“, „Odebrat z přátel“)', () => {
  it.each([
    ['cancels my request', fromAtoB('pending'), A, B, 'cancel'],
    [
      'cancels it after a silent rejection',
      fromAtoB('rejected'),
      A,
      B,
      'cancel',
    ],
    ['unfriends', fromAtoB('accepted'), B, A, 'unfriend'],
  ] as const)('%s', async (_case, row, viewer, other, action) => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(row);
    repository.remove.mockResolvedValue(true);

    await expect(service.remove(viewer, other)).resolves.toBe('none');
    expect(repository.remove).toHaveBeenCalledWith(viewer, other, action);
  });

  it('a request waiting for me is rejected, not deleted', async () => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));

    await expect(service.remove(B, A)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await code(service.remove(B, A))).toBe('NO_FRIENDSHIP');
    expect(repository.remove).not.toHaveBeenCalled();
  });
});

describe('FriendshipService.state and lists', () => {
  it('how I stand to the other, from the pair’s row', async () => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));

    await expect(service.state(B, A)).resolves.toBe('incoming');
    await expect(service.state(A, A)).resolves.toBe('self');
  });

  it('lists my rows only', async () => {
    const { repository, service } = setup();
    repository.list.mockResolvedValue([]);

    await expect(service.lists(A)).resolves.toEqual({
      friends: [],
      incoming: [],
      outgoing: [],
    });
    expect(repository.list).toHaveBeenCalledWith(A);
  });
});

describe('what the button meant (QA-A108, QA-A109)', () => {
  it('„Přijmout“ on a request withdrawn meanwhile is 409 NO_REQUEST, no request of mine goes out', async () => {
    const { repository, limits, notifications, service } = setup();
    repository.findPair.mockResolvedValue(null);

    expect(await code(service.request(B, A, now, { intent: 'accept' }))).toBe(
      'NO_REQUEST',
    );
    expect(limits.limited).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('„Přijmout“ on a waiting request accepts it', async () => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));
    repository.accept.mockResolvedValue(true);

    await expect(
      service.request(B, A, now, { intent: 'accept' }),
    ).resolves.toBe('friends');
  });

  it('„Zrušit žádost“ on a request accepted meanwhile is 409 ALREADY_FRIENDS, the friendship stays', async () => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('accepted'));

    expect(await code(service.remove(A, B, 'cancel'))).toBe('ALREADY_FRIENDS');
    expect(repository.remove).not.toHaveBeenCalled();
  });

  it('„Zrušit žádost“ on my waiting request cancels it', async () => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));
    repository.remove.mockResolvedValue(true);

    await expect(service.remove(A, B, 'cancel')).resolves.toBe('none');
    expect(repository.remove).toHaveBeenCalledWith(A, B, 'cancel');
  });

  it('„Odebrat z přátel“ where only my request waits removes nothing', async () => {
    const { repository, service } = setup();
    repository.findPair.mockResolvedValue(fromAtoB('pending'));

    expect(await code(service.remove(A, B, 'unfriend'))).toBe('NO_FRIENDSHIP');
    expect(repository.remove).not.toHaveBeenCalled();
  });
});
