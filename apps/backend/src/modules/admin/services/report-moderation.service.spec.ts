import { ReportModerationRepository } from '@/modules/admin/repositories/report-moderation.repository';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import { ReportModerationService } from './report-moderation.service';

const now = new Date('2026-11-29T20:00:00.000Z');

describe('ReportModerationService (#542)', () => {
  let repository: MockProxy<ReportModerationRepository>;
  let service: ReportModerationService;
  const input = { outcome: 'dismissed', note: 'Je to v pořádku.' } as const;

  beforeEach(() => {
    repository = mock<ReportModerationRepository>();
    service = new ReportModerationService(repository);
  });

  it('resolves as the signed-in admin', async () => {
    repository.resolve.mockResolvedValue('resolved');

    await service.resolve('r1', 'admin', input, now);

    expect(repository.resolve).toHaveBeenCalledWith('r1', 'admin', input, now);
  });

  it('an action on an untouched target is 409 NO_ACTION_TAKEN', async () => {
    repository.resolve.mockResolvedValueOnce('no-action');
    const refusal = service.resolve('r1', 'admin', input, now);
    await expect(refusal).rejects.toBeInstanceOf(ConflictException);
    await expect(refusal).rejects.toMatchObject({
      response: { code: 'NO_ACTION_TAKEN' },
    });
  });

  it('an unknown report is 404, one resolved already 409 REPORT_NOT_OPEN', async () => {
    repository.resolve.mockResolvedValueOnce(null);
    await expect(
      service.resolve('nope', 'admin', input, now),
    ).rejects.toBeInstanceOf(NotFoundException);

    repository.resolve.mockResolvedValueOnce('not-open');
    const refusal = service.resolve('r1', 'admin', input, now);
    await expect(refusal).rejects.toBeInstanceOf(ConflictException);
    await expect(refusal).rejects.toMatchObject({
      response: { code: 'REPORT_NOT_OPEN' },
    });
  });
});
