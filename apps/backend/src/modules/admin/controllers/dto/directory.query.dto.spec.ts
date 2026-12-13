import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  AdminEventsQueryDto,
  AdminGroupsQueryDto,
  AdminUsersQueryDto,
} from './directory.query.dto';

const parse = <T extends object>(
  dto: new () => T,
  query: Record<string, unknown>,
): { value: T; invalid: string[] } => {
  const value = plainToInstance(dto, query);
  return {
    value,
    invalid: validateSync(value, { whitelist: true }).map((e) => e.property),
  };
};

describe('the directory queries (#353)', () => {
  it('default to all and the first page', () => {
    expect(parse(AdminEventsQueryDto, {}).value).toMatchObject({
      filter: 'all',
      page: 1,
    });
    expect(parse(AdminUsersQueryDto, {}).invalid).toEqual([]);
  });

  it('take the page as a number from the query string', () => {
    expect(parse(AdminGroupsQueryDto, { page: '3' }).value.page).toBe(3);
    expect(parse(AdminGroupsQueryDto, { page: '0' }).invalid).toEqual(['page']);
    expect(parse(AdminGroupsQueryDto, { page: 'x' }).invalid).toEqual(['page']);
  });

  it('accept only their own filters', () => {
    expect(parse(AdminEventsQueryDto, { filter: 'hidden' }).invalid).toEqual(
      [],
    );
    expect(parse(AdminEventsQueryDto, { filter: 'blocked' }).invalid).toEqual([
      'filter',
    ]);
    expect(parse(AdminUsersQueryDto, { filter: 'new' }).invalid).toEqual([]);
    expect(parse(AdminGroupsQueryDto, { filter: 'inactive' }).invalid).toEqual(
      [],
    );
  });

  it('take a search of at most 100 characters', () => {
    expect(parse(AdminUsersQueryDto, { q: 'x'.repeat(101) }).invalid).toEqual([
      'q',
    ]);
  });

  it('take a locality for the events, never an empty one', () => {
    expect(
      parse(AdminEventsQueryDto, { localityId: 'l-praha' }).invalid,
    ).toEqual([]);
    expect(parse(AdminEventsQueryDto, { localityId: '' }).invalid).toEqual([
      'localityId',
    ]);
  });
});
