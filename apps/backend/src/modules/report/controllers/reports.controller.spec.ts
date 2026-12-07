import { ReportService } from '@/modules/report/services/report.service';
import { Identity } from '@/shared/auth/domain/identity';
import { VerifiedUserGuard } from '@/shared/auth/guards/verified-user.guard';
import { ReportThrottlerGuard } from '@/shared/rate-limit/rate-limit.guards';
import {
  ArgumentMetadata,
  BadRequestException,
  PipeTransform,
} from '@nestjs/common';
import { GUARDS_METADATA, PIPES_METADATA } from '@nestjs/common/constants';
import { mock } from 'jest-mock-extended';
import { CreateReportDto } from './dto/create-report.dto';
import { ReportsController } from './reports.controller';

// Factories, so neither better-auth's ESM-only node entry nor the provider's
// e-mail templates are loaded under Jest.
jest.mock('@/shared/auth/utils/get-session-from-request', () => ({
  getSessionFromRequest: jest.fn(),
}));
jest.mock('@/shared/auth/providers/better-auth.provider', () => ({
  InjectBetterAuth: (): void => undefined,
}));

const user = new Identity('u1', 'eva@example.com', 'Eva', 'user');

describe('ReportsController (#542)', () => {
  it('only a signed-in, verified user reports, within the report limit (QA-A232)', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, ReportsController.prototype.create),
    ).toEqual([VerifiedUserGuard, ReportThrottlerGuard]);
  });

  it('reports as the signed-in user, without a note as null', async () => {
    const service = mock<ReportService>();
    const controller = new ReportsController(service);

    await controller.create(
      { targetType: 'user', targetId: 'u2', reason: 'dangerous' },
      user,
    );

    expect(service.report).toHaveBeenCalledWith('u1', {
      targetType: 'user',
      targetId: 'u2',
      reason: 'dangerous',
      note: null,
    });
  });

  it('answers whether the reporter had reported it already (#67)', async () => {
    const service = mock<ReportService>();
    const controller = new ReportsController(service);
    const body = {
      targetType: 'group',
      targetId: 'g1',
      reason: 'spam',
    } as const;

    service.report.mockResolvedValueOnce('created');
    await expect(controller.create(body, user)).resolves.toEqual({
      hasOpenReport: false,
    });
    service.report.mockResolvedValueOnce('duplicate');
    await expect(controller.create(body, user)).resolves.toEqual({
      hasOpenReport: true,
    });
  });

  describe("the body, through the controller's own pipe", () => {
    const pipe = (): PipeTransform => {
      const pipes = Reflect.getMetadata(PIPES_METADATA, ReportsController) as
        PipeTransform[] | undefined;
      expect(pipes).toHaveLength(1);
      return pipes![0]!;
    };
    const body: ArgumentMetadata = { type: 'body', metatype: CreateReportDto };
    const valid = { targetType: 'event', targetId: 'e1', reason: 'spam' };
    const refusal = async (value: unknown): Promise<BadRequestException> =>
      (await Promise.resolve(pipe().transform(value, body)).catch(
        (e: unknown) => e,
      )) as BadRequestException;

    it('takes every reason of the dialog', async () => {
      for (const reason of ['spam', 'inappropriate', 'dangerous', 'other']) {
        await expect(
          pipe().transform({ ...valid, reason }, body),
        ).resolves.toMatchObject({ reason });
      }
    });

    it('takes every target of „Nahlásit“ (#67)', async () => {
      for (const targetType of [
        'event',
        'user',
        'group',
        'rating',
        'participant_rating',
      ]) {
        await expect(
          pipe().transform({ ...valid, targetType }, body),
        ).resolves.toMatchObject({ targetType });
      }
    });

    it('trims the note; a blank one is no note', async () => {
      await expect(
        pipe().transform({ ...valid, note: '  Prodává permanentky.  ' }, body),
      ).resolves.toMatchObject({ note: 'Prodává permanentky.' });
      await expect(
        pipe().transform({ ...valid, note: '   ' }, body),
      ).resolves.toMatchObject({ note: null });
    });

    it('a note over 500 characters is 400', async () => {
      await expect(
        pipe().transform({ ...valid, note: 'a'.repeat(500) }, body),
      ).resolves.toBeDefined();
      const error = await refusal({ ...valid, note: 'a'.repeat(501) });
      expect(error).toBeInstanceOf(BadRequestException);
      expect(error.getResponse()).toMatchObject({
        message: ['Poznámka může mít nejvýš 500 znaků.'],
      });
    });

    it.each([
      [{ ...valid, reason: 'fraud' }, 'Vyber důvod nahlášení.'],
      [{ ...valid, reason: undefined }, 'Vyber důvod nahlášení.'],
      [
        { ...valid, targetType: 'message' },
        'Nahlásit jde akci, uživatele, skupinu nebo hodnocení.',
      ],
      [{ ...valid, targetId: '' }, 'Chybí, co nahlašuješ.'],
    ])('%j is 400', async (value, message) => {
      const error = await refusal(value);
      expect(error).toBeInstanceOf(BadRequestException);
      expect(error.getResponse()).toMatchObject({
        message: expect.arrayContaining([message]),
      });
    });

    it('unknown fields are 400: nobody names the reporter', async () => {
      const error = await refusal({ ...valid, reporterId: 'someone' });
      expect(error).toBeInstanceOf(BadRequestException);
    });
  });
});
