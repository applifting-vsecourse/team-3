import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ResolveReportDto } from './resolve-report.dto';

const check = async (
  body: object,
): Promise<{ dto: ResolveReportDto; errors: string[] }> => {
  const dto = plainToInstance(ResolveReportDto, body);
  return { dto, errors: (await validate(dto)).map((e) => e.property) };
};

describe('ResolveReportDto (#596)', () => {
  it('takes an outcome and a note, trimmed', async () => {
    const { dto, errors } = await check({
      outcome: 'action_taken',
      note: '  Deaktivováno.  ',
    });
    expect(errors).toEqual([]);
    expect(dto.note).toBe('Deaktivováno.');
  });

  it('wants the note: blanks are no reason', async () => {
    expect((await check({ outcome: 'dismissed', note: '   ' })).errors).toEqual(
      ['note'],
    );
    expect((await check({ outcome: 'dismissed' })).errors).toEqual(['note']);
  });

  it('wants one of the two outcomes', async () => {
    expect((await check({ outcome: 'resolved', note: 'x' })).errors).toEqual([
      'outcome',
    ]);
    expect((await check({ note: 'x' })).errors).toEqual(['outcome']);
  });

  it('a note over 500 characters is refused', async () => {
    expect(
      (await check({ outcome: 'dismissed', note: 'x'.repeat(501) })).errors,
    ).toEqual(['note']);
  });
});
