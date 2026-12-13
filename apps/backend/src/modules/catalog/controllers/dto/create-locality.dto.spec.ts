import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateLocalityDto } from './create-locality.dto';

const check = async (
  body: Record<string, unknown>,
): Promise<{ dto: CreateLocalityDto; errors: string[] }> => {
  const dto = plainToInstance(CreateLocalityDto, {
    lat: 49.9,
    lng: 16.4,
    ...body,
  });
  const errors = await validate(dto);
  return { dto, errors: errors.map((error) => error.property) };
};

describe('CreateLocalityDto (#594)', () => {
  it('trims the name and the district', async () => {
    const { dto, errors } = await check({
      name: '  Přívrat ',
      county: ' okres Ústí nad Orlicí  ',
    });
    expect(errors).toEqual([]);
    expect(dto).toMatchObject({
      name: 'Přívrat',
      county: 'okres Ústí nad Orlicí',
    });
  });

  it('a name of spaces only is not a name', async () => {
    expect((await check({ name: '   ' })).errors).toContain('name');
    expect((await check({ name: '' })).errors).toContain('name');
  });
});
