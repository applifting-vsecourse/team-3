import { ReportModerationRepository } from '@/modules/admin/repositories/report-moderation.repository';
import { mock } from 'jest-mock-extended';
import { ReportModerationService } from './report-moderation.service';

const now = new Date('2026-12-06T10:00:00.000Z');

describe('ReportModerationService (#71)', () => {
  it('dismisses the targets’ open reports with why and says how many', async () => {
    const repository = mock<ReportModerationRepository>();
    repository.dismiss.mockResolvedValue(3);
    const targets = [{ targetType: 'event' as const, targetId: 'e1' }];

    await expect(
      new ReportModerationService(repository).dismiss(
        targets,
        'Nic urážlivého',
        'admin1',
        now,
      ),
    ).resolves.toEqual({ dismissed: 3 });
    expect(repository.dismiss).toHaveBeenCalledWith(
      targets,
      'Nic urážlivého',
      'admin1',
      now,
    );
  });
});
