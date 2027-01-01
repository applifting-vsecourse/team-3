import { NotificationCenterService } from '@/modules/notification/services/notification-center.service';
import { Identity } from '@/shared/auth/domain/identity';
import { AuthenticatedUserGuard } from '@/shared/auth/guards/authenticated-user.guard';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { mock } from 'jest-mock-extended';
import { NotificationsController } from './notifications.controller';

// Factories, so neither better-auth's ESM-only node entry nor the provider's
// e-mail templates are loaded under Jest; the guard here needs neither.
jest.mock('@/shared/auth/utils/get-session-from-request', () => ({
  getSessionFromRequest: jest.fn(),
}));
jest.mock('@/shared/auth/providers/better-auth.provider', () => ({
  InjectBetterAuth: (): void => undefined,
}));

const jana = { id: 'u2' } as Identity;

describe('NotificationsController (#86)', () => {
  it('every endpoint needs a session', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, NotificationsController),
    ).toEqual([AuthenticatedUserGuard]);
  });

  it('always asks for the session user’s own upozornění, never an id from the request', async () => {
    const centre = mock<NotificationCenterService>();
    centre.list.mockResolvedValue({
      items: [],
      unreadCount: 0,
      hasMore: false,
      waiting: [],
      waitingUnreadCount: 0,
    });
    centre.bellCounts.mockResolvedValue({ waitingUnread: 2, unread: 5 });
    centre.markAllRead.mockResolvedValue(2);
    const controller = new NotificationsController(centre);

    await controller.list(jana, {});
    await controller.list(jana, { before: 'n9' });
    await expect(controller.unreadCount(jana)).resolves.toEqual({
      count: 2,
      unread: 5,
    });
    await expect(controller.markAllRead(jana)).resolves.toEqual({ marked: 2 });
    await controller.markRead(jana, { ids: ['n1', 'n2'] });

    expect(centre.list).toHaveBeenCalledWith('u2', undefined);
    expect(centre.list).toHaveBeenCalledWith('u2', 'n9');
    expect(centre.bellCounts).toHaveBeenCalledWith('u2');
    expect(centre.markAllRead).toHaveBeenCalledWith('u2');
    expect(centre.markRead).toHaveBeenCalledWith('u2', ['n1', 'n2']);
  });

  it('reads and changes the session user’s own e-mail settings (PO-13)', async () => {
    const centre = mock<NotificationCenterService>();
    const all = {
      emailReminders: true,
      emailEventUpdates: true,
      emailRequests: true,
      emailMessages: false,
      emailRecommendations: true,
    };
    centre.emailPreferences.mockResolvedValue(all);
    centre.updateEmailPreferences.mockResolvedValue(all);
    const controller = new NotificationsController(centre);

    await expect(controller.emailPreferences(jana)).resolves.toEqual(all);
    await controller.updateEmailPreferences(jana, { emailMessages: false });

    expect(centre.emailPreferences).toHaveBeenCalledWith('u2');
    expect(centre.updateEmailPreferences).toHaveBeenCalledWith('u2', {
      emailMessages: false,
    });
  });
});
