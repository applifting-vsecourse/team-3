import { ReportModerationService } from '@/modules/admin/services/report-moderation.service';
import { Identity } from '@/shared/auth/domain/identity';
import { AdminGuard } from '@/shared/auth/guards/admin.guard';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { mock } from 'jest-mock-extended';
import { AdminReportsController } from './admin-reports.controller';

// Factories, so neither better-auth's ESM-only node entry nor the provider's
// e-mail templates are loaded under Jest.
jest.mock('@/shared/auth/utils/get-session-from-request', () => ({
  getSessionFromRequest: jest.fn(),
}));
jest.mock('@/shared/auth/providers/better-auth.provider', () => ({
  InjectBetterAuth: (): void => undefined,
}));

const admin = new Identity('admin1', 'admin@example.com', 'Správce', 'admin');

describe('AdminReportsController (#542, #71)', () => {
  it('the whole queue is behind AdminGuard: a regular user gets 403', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, AdminReportsController),
    ).toEqual([AdminGuard]);
  });

  it('lists by the chips', async () => {
    const reports = mock<ReportModerationService>();
    const queue = {
      targets: [],
      total: 0,
      page: 1,
      pageSize: 20,
      counts: { open: 0, resolved: 0, rejected: 0 },
      open: { reports: 0, targets: 0, oldestAt: null },
    };
    reports.list.mockResolvedValue(queue);
    const query = {
      status: 'open' as const,
      type: 'all' as const,
      sort: 'oldest' as const,
      page: 1,
    };

    await expect(
      new AdminReportsController(reports).list(query),
    ).resolves.toEqual(queue);
    expect(reports.list).toHaveBeenCalledWith(query);
  });

  it('dismisses as the signed-in admin, with why (#71, #596)', async () => {
    const reports = mock<ReportModerationService>();
    reports.dismiss.mockResolvedValue({ dismissed: 2 });
    const targets = [{ targetType: 'event' as const, targetId: 'e1' }];

    await expect(
      new AdminReportsController(reports).dismiss(
        { targets, note: 'Nic urážlivého' },
        admin,
      ),
    ).resolves.toEqual({ dismissed: 2 });
    expect(reports.dismiss).toHaveBeenCalledWith(
      targets,
      'Nic urážlivého',
      'admin1',
    );
  });
});
