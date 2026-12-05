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

describe('AdminReportsController (#542)', () => {
  it('the whole queue is behind AdminGuard: a regular user gets 403', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, AdminReportsController),
    ).toEqual([AdminGuard]);
  });

  it('lists the open reports', async () => {
    const reports = mock<ReportModerationService>();
    reports.listOpen.mockResolvedValue({ reports: [], openCount: 0 });

    await expect(new AdminReportsController(reports).list()).resolves.toEqual({
      reports: [],
      openCount: 0,
    });
  });

  it('resolves as the signed-in admin', async () => {
    const reports = mock<ReportModerationService>();

    const body = { outcome: 'dismissed', note: 'Je to v pořádku.' } as const;

    await new AdminReportsController(reports).resolve('r1', admin, body);

    expect(reports.resolve).toHaveBeenCalledWith('r1', 'admin1', body);
  });
});
