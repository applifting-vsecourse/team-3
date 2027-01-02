import {
  AccountRepository,
  GroupsRunAloneError,
} from '@/modules/account/repositories/account.repository';
import { EventRepository } from '@/modules/event/repositories/event.repository';
import { EventPreviewCardService } from '@/modules/event/services/event-preview-card.service';
import { EventsService } from '@/modules/event/services/events.service';
import { GroupRepository } from '@/modules/group/repositories/group.repository';
import { GroupsService } from '@/modules/group/services/groups.service';
import { NotificationService } from '@/modules/notification/services/notification.service';
import { PersonNameService } from '@/modules/person/services/person-name.service';
import { BetterAuth } from '@/shared/auth/providers/better-auth.provider';
import {
  sessionFreshAgeSeconds,
  verifyCurrentPassword,
} from '@/shared/auth/utils/reauthentication';
import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { mock } from 'jest-mock-extended';
import { AccountService } from './account.service';

jest.mock('@/shared/auth/providers/better-auth.provider', () => ({
  InjectBetterAuth: (): void => undefined,
}));
jest.mock('@/shared/auth/utils/reauthentication', () => ({
  verifyCurrentPassword: jest.fn(),
  sessionFreshAgeSeconds: jest.fn(),
}));
const verify = jest.mocked(verifyCurrentPassword);
const freshAge = jest.mocked(sessionFreshAgeSeconds);

const now = new Date('2026-11-23T12:00:00Z');
const request = (sessionCreatedAt: Date = now) =>
  ({
    headers: {},
    session: { session: { createdAt: sessionCreatedAt } },
  }) as never;

const setup = () => {
  const repository = mock<AccountRepository>();
  const events = mock<EventsService>();
  const groups = mock<GroupsService>();
  const notifications = mock<NotificationService>();
  repository.findAccount.mockResolvedValue({
    email: 'jana@example.com',
    hasPassword: true,
  });
  repository.findAdminMemberships.mockResolvedValue([]);
  repository.deleteAccount.mockResolvedValue([]);
  events.cancelOrganizedEvents.mockResolvedValue([]);
  return {
    repository,
    events,
    groups,
    notifications,
    service: new AccountService(
      repository,
      events,
      groups,
      notifications,
      mock<BetterAuth>(),
      mock<PersonNameService>(),
    ),
  };
};

beforeEach(() => {
  jest.clearAllMocks();
  verify.mockResolvedValue(true);
  freshAge.mockResolvedValue(86_400);
});

describe('AccountService.delete (B-080, #64)', () => {
  it('checks the password with BetterAuth before anything changes', async () => {
    const { repository, events, service } = setup();
    verify.mockResolvedValue(false);

    await expect(
      service.delete('u1', { password: 'spatne' }, request(), now),
    ).rejects.toMatchObject({
      response: { code: 'INVALID_PASSWORD' },
    });
    expect(verify.mock.calls[0][2]).toBe('spatne');
    expect(events.cancelOrganizedEvents).not.toHaveBeenCalled();
    expect(repository.deleteAccount).not.toHaveBeenCalled();
  });

  it('refuses a password account without a password', async () => {
    const { repository, service } = setup();
    await expect(
      service.delete('u1', { confirmation: 'smazat účet' }, request(), now),
    ).rejects.toThrow(BadRequestException);
    expect(verify).not.toHaveBeenCalled();
    expect(repository.deleteAccount).not.toHaveBeenCalled();
  });

  it('cancels the upcoming events with the reason, then anonymizes the account', async () => {
    const { repository, events, service } = setup();
    const order: string[] = [];
    events.cancelOrganizedEvents.mockImplementation(async () => {
      order.push('cancel');
      return ['e1'];
    });
    repository.deleteAccount.mockImplementation(async () => {
      order.push('anonymize');
      return [];
    });

    await service.delete('u1', { password: 'Tajne123' }, request(), now);

    expect(events.cancelOrganizedEvents).toHaveBeenCalledWith(
      'u1',
      'Účet organizátora byl smazán.',
      now,
    );
    expect(repository.deleteAccount).toHaveBeenCalledWith('u1', now);
    expect(order).toEqual(['cancel', 'anonymize']);
  });

  describe('the other admin got out meanwhile (#594, BE-1)', () => {
    it('the group the repository found them last in is deactivated, and the deletion goes on', async () => {
      const { repository, groups, service } = setup();
      repository.deleteAccount
        .mockRejectedValueOnce(new GroupsRunAloneError(['g1', 'g2']))
        .mockResolvedValueOnce([{ eventId: 'e1', assigned: [] }]);

      await service.delete('u1', { password: 'Tajne123' }, request(), now);

      expect(groups.deactivateAndNotify.mock.calls).toEqual([
        ['g1', now, 'u1'],
        ['g2', now, 'u1'],
      ]);
      expect(repository.deleteAccount).toHaveBeenCalledTimes(2);
    });

    it('does not go round forever: after two retries the error is the answer', async () => {
      const { repository, service } = setup();
      repository.deleteAccount.mockRejectedValue(
        new GroupsRunAloneError(['g1']),
      );

      await expect(
        service.delete('u1', { password: 'Tajne123' }, request(), now),
      ).rejects.toBeInstanceOf(GroupsRunAloneError);
      expect(repository.deleteAccount).toHaveBeenCalledTimes(3);
    });

    it('any other error goes straight through, without a retry', async () => {
      const { repository, groups, service } = setup();
      repository.deleteAccount.mockRejectedValue(new Error('db down'));

      await expect(
        service.delete('u1', { password: 'Tajne123' }, request(), now),
      ).rejects.toThrow('db down');
      expect(repository.deleteAccount).toHaveBeenCalledTimes(1);
      expect(groups.deactivateAndNotify).not.toHaveBeenCalled();
    });
  });

  it('deactivates only the groups the person runs alone', async () => {
    const { repository, groups, service } = setup();
    repository.findAdminMemberships.mockResolvedValue([
      {
        groupId: 'alone',
        groupName: 'A',
        groupStatus: 'active',
        activeAdminCount: 1,
      },
      {
        groupId: 'shared',
        groupName: 'B',
        groupStatus: 'active',
        activeAdminCount: 2,
      },
    ]);

    await service.delete('u1', { password: 'Tajne123' }, request(), now);

    expect(groups.deactivateAndNotify).toHaveBeenCalledTimes(1);
    // the members hear of it, not the one deleting their account (#463)
    expect(groups.deactivateAndNotify).toHaveBeenCalledWith('alone', now, 'u1');
  });

  // review #514: as „Deaktivovat skupinu“ (#505), and the person's own event
  // in the group is cancelled by the deactivation, so it is told of once
  it('tells the participants of every cancelled event exactly once', async () => {
    const notifications = mock<NotificationService>();
    // the events as the database has them: the group's „Běh“ is Jana's own
    const status: Record<string, string> = {
      'own-in-group': 'published',
      'other-in-group': 'published',
      'own-elsewhere': 'published',
    };
    const groupRepository = mock<GroupRepository>();
    groupRepository.deactivateGroup.mockImplementation(async () => {
      const cancelled = ['own-in-group', 'other-in-group'].filter(
        (id) => status[id] === 'published',
      );
      for (const id of cancelled) status[id] = 'cancelled';
      return { cancelled, requesters: [] };
    });
    const eventRepository = mock<EventRepository>();
    eventRepository.findUpcomingOrganized.mockImplementation(async () =>
      ['own-in-group', 'own-elsewhere']
        .filter((id) => status[id] === 'published')
        .map((id) => ({ id, status: 'published' as const })),
    );
    eventRepository.cancelEvent.mockImplementation(async (id) => {
      if (status[id] !== 'published') return false;
      status[id] = 'cancelled';
      return true;
    });
    const repository = mock<AccountRepository>();
    repository.findAccount.mockResolvedValue({
      email: 'jana@example.com',
      hasPassword: true,
    });
    repository.findAdminMemberships.mockResolvedValue([
      {
        groupId: 'g1',
        groupName: 'Běžci',
        groupStatus: 'active',
        activeAdminCount: 1,
      },
    ]);
    repository.deleteAccount.mockResolvedValue([]);
    const service = new AccountService(
      repository,
      new EventsService(
        eventRepository,
        notifications,
        mock<EventPreviewCardService>(),
      ),
      new GroupsService(groupRepository, notifications),
      notifications,
      mock<BetterAuth>(),
      mock<PersonNameService>(),
    );

    await service.delete('u1', { password: 'Tajne123' }, request(), now);

    const cancelledNotices = notifications.notify.mock.calls
      .map(([notification]) => notification)
      .filter((notification) => notification.type === 'event-cancelled');
    expect(cancelledNotices).toEqual([
      // cancelled with the group: its members get the group's e-mail instead (#463)
      {
        type: 'event-cancelled',
        eventId: 'own-in-group',
        deactivatedGroupId: 'g1',
      },
      {
        type: 'event-cancelled',
        eventId: 'other-in-group',
        deactivatedGroupId: 'g1',
      },
      { type: 'event-cancelled', eventId: 'own-elsewhere' },
    ]);
  });

  it('tells the organizers of the events where a place was given up', async () => {
    const { repository, notifications, service } = setup();
    repository.deleteAccount.mockResolvedValue([
      { eventId: 'e7', assigned: ['u8'] },
    ]);

    await service.delete('u1', { password: 'Tajne123' }, request(), now);

    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'participant-left',
      eventId: 'e7',
      participantId: 'u1',
    });
    // who got the place from the waitlist, and the rest of it, as after leaving the event
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'place-assigned',
      eventId: 'e7',
      participantId: 'u8',
    });
    expect(notifications.notify).toHaveBeenCalledWith({
      type: 'place-freed',
      eventId: 'e7',
    });
  });

  it('confirms a Google-only account by the phrase and a fresh sign-in', async () => {
    const { repository, service } = setup();
    repository.findAccount.mockResolvedValue({
      email: 'g@example.com',
      hasPassword: false,
    });

    await service.delete(
      'u1',
      { confirmation: 'Smazat účet' },
      request(new Date(now.getTime() - 60_000)),
      now,
    );
    expect(verify).not.toHaveBeenCalled();
    expect(repository.deleteAccount).toHaveBeenCalled();

    repository.deleteAccount.mockClear();
    await expect(
      service.delete(
        'u1',
        { confirmation: 'smazat účet' },
        request(new Date(now.getTime() - 2 * 86_400_000)),
        now,
      ),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.delete('u1', { confirmation: 'ano' }, request(), now),
    ).rejects.toMatchObject({ response: { code: 'CONFIRMATION_MISMATCH' } });
    expect(repository.deleteAccount).not.toHaveBeenCalled();
  });

  it('refuses an account deleted meanwhile', async () => {
    const { repository, service } = setup();
    repository.findAccount.mockResolvedValue(null);
    await expect(
      service.delete('u1', { password: 'x' }, request(), now),
    ).rejects.toThrow(UnauthorizedException);

    const second = setup();
    second.repository.deleteAccount.mockResolvedValue(null);
    await expect(
      second.service.delete('u1', { password: 'x' }, request(), now),
    ).rejects.toThrow(UnauthorizedException);
    expect(second.notifications.notify).not.toHaveBeenCalled();
  });
});

describe('AccountService.summary and export (#64)', () => {
  it('names the groups run alone and the events to cancel', async () => {
    const { repository, service } = setup();
    repository.findAdminMemberships.mockResolvedValue([
      {
        groupId: 'g1',
        groupName: 'Běžci',
        groupStatus: 'active',
        activeAdminCount: 1,
      },
    ]);
    repository.countUpcomingOrganized.mockResolvedValue(2);

    await expect(service.summary('u1', request(), now)).resolves.toEqual({
      hasPassword: true,
      confirmationPhrase: 'smazat účet',
      groupsRunAlone: [{ id: 'g1', name: 'Běžci' }],
      upcomingOrganizedCount: 2,
      needsReauthentication: false,
    });
  });

  it('says beforehand that a Google account signed in over freshAge ago must sign in again (QA-A246)', async () => {
    const { repository, service } = setup();
    repository.findAccount.mockResolvedValue({
      email: 'jana@example.com',
      hasPassword: false,
    });
    const dayAgo = new Date(now.getTime() - 86_400_000);
    const hourAgo = new Date(now.getTime() - 3_600_000);

    await expect(
      service.summary('u1', request(dayAgo), now),
    ).resolves.toMatchObject({ needsReauthentication: true });
    await expect(
      service.summary('u1', request(hourAgo), now),
    ).resolves.toMatchObject({ needsReauthentication: false });
  });

  it('never asks a password account to sign in again: the password is the proof', async () => {
    const { service } = setup();
    const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
    await expect(
      service.summary('u1', request(weekAgo), now),
    ).resolves.toMatchObject({ needsReauthentication: false });
  });

  it('exports nothing for a deleted account', async () => {
    const { repository, service } = setup();
    repository.exportRows.mockResolvedValue(null);
    await expect(service.export('u1', now)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
