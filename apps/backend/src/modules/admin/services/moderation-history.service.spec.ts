import type { ModerationHistoryRepository } from '@/modules/admin/repositories/moderation-history.repository';
import type { EventModerationService } from '@/modules/admin/services/event-moderation.service';
import type { GroupModerationService } from '@/modules/admin/services/group-moderation.service';
import type { UserModerationService } from '@/modules/admin/services/user-moderation.service';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { mock } from 'jest-mock-extended';
import { ModerationHistoryService } from './moderation-history.service';

const now = new Date('2026-12-06T10:00:00.000Z');

const setup = (): {
  repository: ReturnType<typeof mock<ModerationHistoryRepository>>;
  users: ReturnType<typeof mock<UserModerationService>>;
  events: ReturnType<typeof mock<EventModerationService>>;
  groups: ReturnType<typeof mock<GroupModerationService>>;
  service: ModerationHistoryService;
} => {
  const repository = mock<ModerationHistoryRepository>();
  const users = mock<UserModerationService>();
  const events = mock<EventModerationService>();
  const groups = mock<GroupModerationService>();
  return {
    repository,
    users,
    events,
    groups,
    service: new ModerationHistoryService(repository, users, events, groups),
  };
};

const action = {
  targetType: 'user',
  targetId: 'u1',
  revertedAt: null,
  parentId: null,
};

describe('ModerationHistoryService.revert (#71, B-063: „Zásah jde vrátit“)', () => {
  it('a block: unblocks the user', async () => {
    const { repository, users, service } = setup();
    repository.findAction.mockResolvedValue({ ...action, type: 'block_user' });

    await service.revert('a1', 'admin1', now);

    expect(users.unblockUser).toHaveBeenCalledWith('u1', 'admin1', now);
  });

  it('a deactivation: publishes the event again', async () => {
    const { repository, events, service } = setup();
    repository.findAction.mockResolvedValue({
      ...action,
      type: 'hide_event',
      targetType: 'event',
      targetId: 'e1',
    });

    await service.revert('a1', 'admin1', now);

    expect(events.unhideEvent).toHaveBeenCalledWith('e1', 'admin1', now);
  });

  it('a group deactivation: activates the group again (#71)', async () => {
    const { repository, groups, service } = setup();
    repository.findAction.mockResolvedValue({
      ...action,
      type: 'hide_group',
      targetType: 'group',
      targetId: 'g1',
    });

    await service.revert('a1', 'admin1', now);

    expect(groups.unhideGroup).toHaveBeenCalledWith('g1', 'admin1', now);
  });

  it('a deleted rating: puts it back', async () => {
    const { repository, service } = setup();
    repository.findAction.mockResolvedValue({
      ...action,
      type: 'delete_rating',
      targetType: 'participant_rating',
      targetId: 'p1',
    });
    repository.restoreRating.mockResolvedValue('restored');

    await service.revert('a1', 'admin1', now);

    expect(repository.restoreRating).toHaveBeenCalledWith(
      'participant_rating',
      'p1',
      'admin1',
      now,
    );
  });

  it('refuses what is reverted already or can’t go back', async () => {
    const { repository, users, service } = setup();
    repository.findAction.mockResolvedValueOnce({
      ...action,
      type: 'block_user',
      revertedAt: now,
    });
    await expect(service.revert('a1', 'admin1', now)).rejects.toMatchObject({
      response: { code: 'ALREADY_REVERTED' },
    });
    repository.findAction.mockResolvedValueOnce({
      ...action,
      type: 'dismiss_reports',
    });
    await expect(service.revert('a1', 'admin1', now)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(users.unblockUser).not.toHaveBeenCalled();
  });

  it('no such intervention', async () => {
    const { repository, service } = setup();
    repository.findAction.mockResolvedValue(null);

    await expect(service.revert('a1', 'admin1', now)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('ModerationHistoryService.exportCsv', () => {
  it('the rows the filters match, as CSV', async () => {
    const { repository, service } = setup();
    repository.exportRows.mockResolvedValue([]);
    const params = { filter: 'reverted', period: '30d', q: '' } as const;

    await expect(service.exportCsv(params, now)).resolves.toContain(
      'Kdy;Kdo;Zásah',
    );
    expect(repository.exportRows).toHaveBeenCalledWith(params, now);
  });
});
