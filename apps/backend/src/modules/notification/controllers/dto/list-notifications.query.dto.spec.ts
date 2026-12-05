import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListNotificationsQueryDto } from './notification.dto';

describe('ListNotificationsQueryDto (#596)', () => {
  const errors = (query: object): Promise<unknown[]> =>
    validate(plainToInstance(ListNotificationsQueryDto, query));

  it('has no required parameter, and takes a cursor id', async () => {
    expect(await errors({})).toEqual([]);
    expect(await errors({ before: 'clx123' })).toEqual([]);
  });

  it('refuses a cursor that is not a short string', async () => {
    expect(await errors({ before: 'x'.repeat(65) })).not.toEqual([]);
    expect(await errors({ before: ['a', 'b'] })).not.toEqual([]);
  });
});
