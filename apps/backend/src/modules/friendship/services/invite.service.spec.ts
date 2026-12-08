import { FriendshipRepository } from '@/modules/friendship/repositories/friendship.repository';
import { InviteRepository } from '@/modules/friendship/repositories/invite.repository';
import { FriendRequestLimitRepository } from '@/modules/friendship/repositories/request-limit.repository';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { PremiumService } from '@/modules/premium/services/premium.service';
import type { Config } from '@/shared/config/config.service';
import { mock, type MockProxy } from 'jest-mock-extended';
import { InviteService } from './invite.service';

const NEW = 'invitee';
const INVITER = 'inviter';
const CODE = 'q3Zr1hXkE0bLw9yT2vNcAa';
const now = new Date('2026-11-23T10:00:00.000Z');
const inviter = {
  id: INVITER,
  nickname: 'Tomáš N.',
  interests: ['Volejbal'],
};

const setup = (): {
  invites: MockProxy<InviteRepository>;
  friendships: MockProxy<FriendshipRepository>;
  notifications: MockProxy<NotificationService>;
  limits: MockProxy<FriendRequestLimitRepository>;
  service: InviteService;
} => {
  const invites = mock<InviteRepository>();
  invites.findInviter.mockResolvedValue(inviter);
  invites.findInvitee.mockResolvedValue({ createdAt: now, invitedById: null });
  invites.countInvited.mockResolvedValue(0);
  invites.claim.mockResolvedValue(true);
  const friendships = mock<FriendshipRepository>();
  friendships.findPair.mockResolvedValue(null);
  const notifications = mock<NotificationService>();
  const limits = mock<FriendRequestLimitRepository>();
  limits.limited.mockResolvedValue('written');
  const premium = mock<PremiumService>();
  premium.planOf.mockResolvedValue('free');
  const service = new InviteService(
    invites,
    friendships,
    notifications,
    { frontendUrl: 'https://hobbyhub.test' } as Config,
    limits,
    premium,
  );
  service.random = (size): Uint8Array => new Uint8Array(size).fill(1);
  return { invites, friendships, notifications, limits, service };
};

const code = async (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => 'resolved',
    (error: { getResponse: () => { code: string } }) =>
      error.getResponse().code,
  );

describe('InviteService.mine („Pozvi kamaráda“, #406)', () => {
  it('returns the existing code as a link on the frontend, with the count', async () => {
    const { invites, service } = setup();
    invites.findCode.mockResolvedValue(CODE);
    invites.countInvited.mockResolvedValue(3);

    await expect(service.mine(NEW)).resolves.toEqual({
      code: CODE,
      url: `https://hobbyhub.test/pozvanka/${CODE}`,
      joinedCount: 3,
    });
    expect(invites.assignCode).not.toHaveBeenCalled();
  });

  it('draws a code on the first ask', async () => {
    const { invites, service } = setup();
    invites.findCode.mockResolvedValue(null);
    invites.assignCode.mockResolvedValue(true);

    const { code: drawn } = await service.mine(NEW);

    expect(drawn).toBe('AQEBAQEBAQEBAQEBAQEBAQ');
    expect(invites.assignCode).toHaveBeenCalledWith(NEW, drawn);
  });

  it('takes the code another tab drew meanwhile', async () => {
    const { invites, service } = setup();
    invites.findCode.mockResolvedValueOnce(null).mockResolvedValueOnce(CODE);
    invites.assignCode.mockResolvedValue(false);

    await expect(service.mine(NEW)).resolves.toMatchObject({ code: CODE });
  });
});

describe('InviteService.regenerate („Vytvořit nový odkaz“, #406)', () => {
  it('replaces the code', async () => {
    const { invites, service } = setup();
    invites.replaceCode.mockResolvedValue(true);

    await expect(service.regenerate(NEW)).resolves.toMatchObject({
      code: 'AQEBAQEBAQEBAQEBAQEBAQ',
    });
    expect(invites.replaceCode).toHaveBeenCalledWith(
      NEW,
      'AQEBAQEBAQEBAQEBAQEBAQ',
    );
  });
});

describe('InviteService.inviter (#406, #554)', () => {
  it('shows the inviter’s public name, interests and a count of upcoming events, nothing else', async () => {
    const { invites, service } = setup();
    invites.countUpcomingEvents.mockResolvedValue(2);

    const answer = await service.inviter(CODE, now);

    // the shape a visitor gets: no event, no title, no place, no date — only a number
    expect(answer).toEqual({ ...inviter, upcomingEventsCount: 2 });
    expect(Object.keys(answer).sort()).toEqual([
      'id',
      'interests',
      'nickname',
      'upcomingEventsCount',
    ]);
    expect(invites.countUpcomingEvents).toHaveBeenCalledWith(INVITER, now);
  });

  it('a malformed code is 404 without a query', async () => {
    const { invites, service } = setup();
    await expect(code(service.inviter('nope'))).resolves.toBe(
      'INVITE_NOT_FOUND',
    );
    expect(invites.findInviter).not.toHaveBeenCalled();
    expect(invites.countUpcomingEvents).not.toHaveBeenCalled();
  });

  it('no such code, a replaced one, a blocked or deleted inviter: the same 404, nothing counted', async () => {
    const { invites, service } = setup();
    invites.findInviter.mockResolvedValue(null);
    await expect(code(service.inviter(CODE))).resolves.toBe('INVITE_NOT_FOUND');
    expect(invites.countUpcomingEvents).not.toHaveBeenCalled();
  });
});

describe('InviteService.preview (link preview, #475)', () => {
  it('the inviter’s first name only', async () => {
    const { service } = setup();
    const html = await service.preview(CODE);
    expect(html).toContain('content="Tomáš tě zve na HobbyHub"');
    expect(html).not.toContain('Novák');
  });

  it('no such code, a blocked or deleted inviter: the generic title, no error', async () => {
    const { invites, service } = setup();
    invites.findInviter.mockResolvedValue(null);
    const html = await service.preview(CODE);
    expect(html).toContain('content="Pozvánka na HobbyHub"');
    expect(html).toContain(`url=https://hobbyhub.test/pozvanka/${CODE}`);
  });

  it('a malformed code: the generic title without a query', async () => {
    const { invites, service } = setup();
    await expect(service.preview('nope')).resolves.toContain(
      'content="Pozvánka na HobbyHub"',
    );
    expect(invites.findInviter).not.toHaveBeenCalled();
  });
});

describe('InviteService.accept (the onboarding’s last step, #406, #554)', () => {
  it('a new account: a request that waits for the inviter, and one notice saying both', async () => {
    const { invites, friendships, limits, notifications, service } = setup();

    await expect(service.accept(NEW, CODE, true, now)).resolves.toBe(
      'outgoing',
    );
    expect(invites.claim).toHaveBeenCalledWith(NEW, INVITER, now);
    // an ordinary request through the daily limit, never a friendship at once
    expect(limits.limited).toHaveBeenCalledWith(
      NEW,
      INVITER,
      'create',
      new Date('2026-11-22T23:00:00.000Z'),
      now,
      'free',
    );
    expect(friendships.accept).not.toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledTimes(1);
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'friend-invite-joined',
      fromId: NEW,
      toId: INVITER,
      friendship: 'requested',
    });
  });

  it('„Teď ne“: no request, the inviter still hears who joined', async () => {
    const { limits, notifications, service } = setup();

    await expect(service.accept(NEW, CODE, false, now)).resolves.toBe('none');
    expect(limits.limited).not.toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'friend-invite-joined',
      fromId: NEW,
      toId: INVITER,
      friendship: null,
    });
  });

  it('the inviter asked first: accepting their request makes friends, said in the one notice', async () => {
    const { friendships, limits, notifications, service } = setup();
    friendships.findPair.mockResolvedValue({
      requesterId: INVITER,
      addresseeId: NEW,
      status: 'pending',
    });
    friendships.accept.mockResolvedValue(true);

    await expect(service.accept(NEW, CODE, true, now)).resolves.toBe('friends');
    expect(friendships.accept).toHaveBeenCalledWith(NEW, INVITER, now);
    expect(limits.limited).not.toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledTimes(1);
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'friend-invite-joined',
        friendship: 'friends',
      }),
    );
  });

  it('sent twice (double submit, a second tab): the second answer writes and tells nothing', async () => {
    const { invites, friendships, limits, notifications, service } = setup();
    await service.accept(NEW, CODE, true, now);

    // the first answer claimed the account and its request now waits
    invites.findInvitee.mockResolvedValue({
      createdAt: now,
      invitedById: INVITER,
    });
    friendships.findPair.mockResolvedValue({
      requesterId: NEW,
      addresseeId: INVITER,
      status: 'pending',
    });
    limits.limited.mockClear();
    notifications.notify.mockClear();

    await expect(service.accept(NEW, CODE, true, now)).resolves.toBe(
      'outgoing',
    );
    expect(invites.claim).toHaveBeenCalledTimes(1);
    expect(limits.limited).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('asked again after „Teď ne“: an ordinary request, told as one', async () => {
    const { invites, notifications, service } = setup();
    invites.findInvitee.mockResolvedValue({
      createdAt: now,
      invitedById: INVITER,
    });

    await expect(service.accept(NEW, CODE, true, now)).resolves.toBe(
      'outgoing',
    );
    expect(invites.claim).not.toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'friend-request',
      fromId: NEW,
      toId: INVITER,
    });
  });

  it('the inviter quietly rejected my request: the invite doesn’t override it', async () => {
    const { friendships, limits, notifications, service } = setup();
    friendships.findPair.mockResolvedValue({
      requesterId: NEW,
      addresseeId: INVITER,
      status: 'rejected',
    });

    await expect(service.accept(NEW, CODE, true, now)).resolves.toBe(
      'outgoing',
    );
    expect(limits.limited).not.toHaveBeenCalled();
    // joined is still news, without a request
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'friend-invite-joined',
        friendship: null,
      }),
    );
  });

  it('an older account sends an ordinary request', async () => {
    const { invites, notifications, limits, service } = setup();
    invites.findInvitee.mockResolvedValue({
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      invitedById: null,
    });

    await expect(service.accept(NEW, CODE, true, now)).resolves.toBe(
      'outgoing',
    );
    expect(invites.claim).not.toHaveBeenCalled();
    expect(limits.limited).toHaveBeenCalledWith(
      NEW,
      INVITER,
      'create',
      expect.any(Date),
      now,
      'free',
    );
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'friend-request',
      fromId: NEW,
      toId: INVITER,
    });
  });

  it('past 20 sign-ups a day the code is ignored: an ordinary request', async () => {
    const { invites, notifications, service } = setup();
    invites.countInvited.mockResolvedValue(20);

    await expect(service.accept(NEW, CODE, true, now)).resolves.toBe(
      'outgoing',
    );
    expect(invites.claim).not.toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'friend-request' }),
    );
  });

  it('an ordinary request counts towards the daily limit (#84)', async () => {
    const { invites, limits, notifications, service } = setup();
    invites.findInvitee.mockResolvedValue({
      createdAt: now,
      invitedById: INVITER,
    });
    limits.limited.mockResolvedValue('limit');

    await expect(code(service.accept(NEW, CODE, true, now))).resolves.toBe(
      'FRIEND_REQUEST_DAILY_LIMIT',
    );
    expect(limits.limited).toHaveBeenCalledWith(
      NEW,
      INVITER,
      'create',
      new Date('2026-11-22T23:00:00.000Z'),
      now,
      'free',
    );
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('a newcomer over the daily limit: the inviter hears who joined, without a request', async () => {
    const { limits, notifications, service } = setup();
    limits.limited.mockResolvedValue('limit');

    await expect(code(service.accept(NEW, CODE, true, now))).resolves.toBe(
      'FRIEND_REQUEST_DAILY_LIMIT',
    );
    expect(notifications.notify).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'friend-invite-joined',
        friendship: null,
      }),
    );
  });

  it('another tab claimed first: no second „joined“', async () => {
    const { invites, notifications, service } = setup();
    invites.claim.mockResolvedValue(false);

    await service.accept(NEW, CODE, true, now);

    expect(notifications.notify).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'friend-invite-joined' }),
    );
  });

  it('already friends: nothing written, nobody told', async () => {
    const { invites, friendships, notifications, service } = setup();
    invites.findInvitee.mockResolvedValue({
      createdAt: now,
      invitedById: INVITER,
    });
    friendships.findPair.mockResolvedValue({
      requesterId: INVITER,
      addresseeId: NEW,
      status: 'accepted',
    });

    await expect(service.accept(NEW, CODE, true, now)).resolves.toBe('friends');
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('decides once more when the pair changed meanwhile', async () => {
    const { friendships, limits, service } = setup();
    // the request lost the race: the inviter's own request got in first
    limits.limited.mockResolvedValueOnce('unchanged');
    friendships.findPair.mockResolvedValueOnce(null).mockResolvedValueOnce({
      requesterId: INVITER,
      addresseeId: NEW,
      status: 'pending',
    });
    friendships.accept.mockResolvedValue(true);

    await expect(service.accept(NEW, CODE, true, now)).resolves.toBe('friends');
    expect(friendships.accept).toHaveBeenCalledWith(NEW, INVITER, now);
  });

  it('refuses one’s own invite', async () => {
    const { invites, service } = setup();
    await expect(code(service.accept(INVITER, CODE, true, now))).resolves.toBe(
      'SELF',
    );
    expect(invites.claim).not.toHaveBeenCalled();
  });

  it('an invalid code, a replaced one or a blocked or deleted inviter is 404', async () => {
    const { invites, service } = setup();
    invites.findInviter.mockResolvedValue(null);
    await expect(code(service.accept(NEW, CODE, true, now))).resolves.toBe(
      'INVITE_NOT_FOUND',
    );
    expect(invites.claim).not.toHaveBeenCalled();
  });

  it('never counts events for the onboarding’s answer', async () => {
    const { invites, service } = setup();
    await service.accept(NEW, CODE, true, now);
    expect(invites.countUpcomingEvents).not.toHaveBeenCalled();
  });
});
