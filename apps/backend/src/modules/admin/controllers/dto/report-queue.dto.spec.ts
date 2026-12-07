import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { DismissReportsDto, ReportQueueQueryDto } from './report-queue.dto';

const invalid = <T extends object>(
  dto: new () => T,
  value: Record<string, unknown>,
): string[] =>
  validateSync(plainToInstance(dto, value), { whitelist: true }).map(
    (e) => e.property,
  );

describe('the queue’s query and dismissing (#71)', () => {
  it('defaults to the open ones of every type, the oldest first', () => {
    expect(plainToInstance(ReportQueueQueryDto, {})).toMatchObject({
      status: 'open',
      type: 'all',
      sort: 'oldest',
      page: 1,
    });
    expect(invalid(ReportQueueQueryDto, { status: 'deleted' })).toEqual([
      'status',
    ]);
    expect(
      invalid(ReportQueueQueryDto, { type: 'participant_rating' }),
    ).toEqual(['type']);
  });

  it('dismisses one to a hundred targets of known types', () => {
    const note = 'Nic urážlivého';
    expect(invalid(DismissReportsDto, { targets: [], note })).toEqual([
      'targets',
    ]);
    expect(
      invalid(DismissReportsDto, {
        targets: [{ targetType: 'comment', targetId: 'x' }],
        note,
      }),
    ).toEqual(['targets']);
    expect(
      invalid(DismissReportsDto, {
        targets: [{ targetType: 'rating', targetId: 'r1' }],
        note,
      }),
    ).toEqual([]);
  });

  it('a dismissal may say why, at most 500 characters (#596, Figma S-01zd)', () => {
    const targets = [{ targetType: 'rating', targetId: 'r1' }];
    expect(invalid(DismissReportsDto, { targets })).toEqual([]);
    expect(invalid(DismissReportsDto, { targets, note: '   ' })).toEqual([]);
    // blank is no reason: stored as none
    expect(
      plainToInstance(DismissReportsDto, { targets, note: '   ' }).note,
    ).toBeUndefined();
    expect(
      plainToInstance(DismissReportsDto, { targets, note: ' Spor. ' }).note,
    ).toBe('Spor.');
    expect(
      invalid(DismissReportsDto, { targets, note: 'x'.repeat(501) }),
    ).toEqual(['note']);
  });
});
