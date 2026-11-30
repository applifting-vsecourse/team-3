import { NewReport } from '@/modules/report/domain/report';
import { ReportRepository } from '@/modules/report/repositories/report.repository';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import { ReportService } from './report.service';

const report: NewReport = {
  targetType: 'event',
  targetId: 'e1',
  reason: 'inappropriate',
  note: null,
};

describe('ReportService (#542)', () => {
  let repository: MockProxy<ReportRepository>;
  let service: ReportService;

  beforeEach(() => {
    repository = mock<ReportRepository>();
    service = new ReportService(repository);
  });

  it('passes the report on as the signed-in reporter, decided under the lock', async () => {
    repository.create.mockResolvedValue({ ok: true, outcome: 'created' });

    await service.report('u1', report);

    expect(repository.create).toHaveBeenCalledWith(
      'u1',
      report,
      expect.any(Function),
    );
  });

  it('a duplicate answers the same as the first report', async () => {
    repository.create.mockResolvedValue({ ok: true, outcome: 'duplicate' });

    await expect(service.report('u1', report)).resolves.toBeUndefined();
  });

  it('an unknown target is 404', async () => {
    repository.create.mockResolvedValue(null);

    await expect(service.report('u1', report)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('one’s own event or oneself is 409 with its code', async () => {
    repository.create.mockResolvedValue({ ok: false, refusal: 'OWN_EVENT' });

    const refusal = service.report('org', report);
    await expect(refusal).rejects.toBeInstanceOf(ConflictException);
    await expect(refusal).rejects.toMatchObject({
      response: { code: 'OWN_EVENT', message: 'Vlastní akci nahlásit nejde.' },
    });
  });
});
