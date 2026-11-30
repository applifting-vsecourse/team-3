import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ListGroupsQueryDto } from './list-groups.query.dto';

// Same transform the controller's ValidationPipe runs on the raw query string.
const parse = (
  query: Record<string, unknown>,
): { dto: ListGroupsQueryDto; invalid: string[] } => {
  const dto = plainToInstance(ListGroupsQueryDto, query);
  const errors = validateSync(dto, { whitelist: true });
  return { dto, invalid: errors.map((error) => error.property) };
};

describe('ListGroupsQueryDto', () => {
  it('accepts an empty query', () => {
    expect(parse({}).invalid).toEqual([]);
  });

  it('takes a search of at most 100 characters (#535)', () => {
    expect(parse({ q: 'Vinohrady' }).invalid).toEqual([]);
    expect(parse({ q: 'x'.repeat(101) }).invalid).toEqual(['q']);
  });

  it('reads upcoming as a boolean and refuses anything else (#535)', () => {
    expect(parse({ upcoming: 'true' }).dto.upcoming).toBe(true);
    expect(parse({ upcoming: 'false' }).dto.upcoming).toBe(false);
    expect(parse({ upcoming: 'ano' }).invalid).toEqual(['upcoming']);
  });
});
