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
    expect(invalid(DismissReportsDto, { targets: [] })).toEqual(['targets']);
    expect(
      invalid(DismissReportsDto, {
        targets: [{ targetType: 'comment', targetId: 'x' }],
      }),
    ).toEqual(['targets']);
    expect(
      invalid(DismissReportsDto, {
        targets: [{ targetType: 'rating', targetId: 'r1' }],
      }),
    ).toEqual([]);
  });
});
