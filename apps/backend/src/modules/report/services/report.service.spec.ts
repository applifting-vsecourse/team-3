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

  it('says whether the report is new or the reporter’s open one was there (#67)', async () => {
    repository.create.mockResolvedValueOnce({ ok: true, outcome: 'created' });
    await expect(service.report('u1', report)).resolves.toBe('created');

    repository.create.mockResolvedValueOnce({ ok: true, outcome: 'duplicate' });
    await expect(service.report('u1', report)).resolves.toBe('duplicate');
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

  it.each([
    ['OWN_GROUP', 'Skupinu, kterou spravuješ, nahlásit nejde.'],
    ['OWN_RATING', 'Vlastní hodnocení nahlásit nejde.'],
    ['GROUP_INACTIVE', 'Skupina už není aktivní.'],
  ] as const)('%s is 409 in Czech (#67)', async (code, message) => {
    repository.create.mockResolvedValue({ ok: false, refusal: code });

    await expect(service.report('u1', report)).rejects.toMatchObject({
      response: { code, message },
    });
  });

  it('an unknown group or rating is 404 in its own words (#67)', async () => {
    repository.create.mockResolvedValue(null);

    await expect(
      service.report('u1', { ...report, targetType: 'group' }),
    ).rejects.toMatchObject({ message: 'Skupina neexistuje.' });
    await expect(
      service.report('u1', { ...report, targetType: 'participant_rating' }),
    ).rejects.toMatchObject({ message: 'Hodnocení neexistuje.' });
  });
});
