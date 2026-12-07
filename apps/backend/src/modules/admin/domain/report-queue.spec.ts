import { queueOrder, queueWhere } from './report-queue';

describe('the queue of reports (#71)', () => {
  it('filters by the status, and a rating is both tables of ratings', () => {
    expect(queueWhere('open', 'all')).toEqual({ status: 'open' });
    expect(queueWhere('rejected', 'event')).toEqual({
      status: 'rejected',
      targetType: { in: ['event'] },
    });
    expect(queueWhere('resolved', 'rating')).toEqual({
      status: 'resolved',
      targetType: { in: ['rating', 'participant_rating'] },
    });
  });

  it('orders the longest waiting first by default, ties by the target', () => {
    expect(queueOrder('oldest')).toEqual([
      { _min: { createdAt: 'asc' } },
      { targetType: 'asc' },
      { targetId: 'asc' },
    ]);
    expect(queueOrder('newest')[0]).toEqual({ _max: { createdAt: 'desc' } });
    expect(queueOrder('most').slice(0, 2)).toEqual([
      { _count: { id: 'desc' } },
      { _min: { createdAt: 'asc' } },
    ]);
  });
});
