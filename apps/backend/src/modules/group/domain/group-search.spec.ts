import { matchesGroupSearch, type SearchableGroup } from './group-search';

const group = (
  name: string,
  description: string | null = null,
): SearchableGroup => ({
  name,
  description,
});

describe('matchesGroupSearch (#535)', () => {
  it('finds „Vinohrady“ in the name without case and diacritics', () => {
    const volejbal = group('Volejbal Sokol Vinohrady');
    expect(matchesGroupSearch(volejbal, 'Vinohrady')).toBe(true);
    expect(matchesGroupSearch(volejbal, '  vinohrady ')).toBe(true);
    expect(matchesGroupSearch(group('Běžci z Žižkova'), 'BEZCI zizkov')).toBe(
      true,
    );
    expect(matchesGroupSearch(volejbal, 'Letná')).toBe(false);
  });

  it('finds in the description, and a group without one by its name only', () => {
    expect(
      matchesGroupSearch(
        group('Středeční deskovky', 'Hrajeme v kavárně na Vinohradech.'),
        'vinohrad',
      ),
    ).toBe(true);
    expect(matchesGroupSearch(group('Deskovky'), 'kavárna')).toBe(false);
  });

  it('needs every word, each in the name or the description', () => {
    const deskovky = group('Deskovky Vinohrady', 'Hrajeme každou středu.');
    expect(matchesGroupSearch(deskovky, 'deskovky stredu')).toBe(true);
    expect(matchesGroupSearch(deskovky, 'deskovky patek')).toBe(false);
  });

  it('an empty query matches everything', () => {
    expect(matchesGroupSearch(group('Florbal'), '')).toBe(true);
    expect(matchesGroupSearch(group('Florbal'), '   ')).toBe(true);
  });

  it("finds a group by its activity and the activity's other names, as /akce does (QA-A271)", () => {
    const sokol: SearchableGroup = {
      name: 'Sokol Vinohrady',
      description: null,
      activity: { name: 'Stolní tenis', keywords: ['pinčes', 'ping pong'] },
    };
    expect(matchesGroupSearch(sokol, 'pinces')).toBe(true);
    expect(matchesGroupSearch(sokol, 'stolni tenis vinohrady')).toBe(true);
    expect(matchesGroupSearch(sokol, 'volejbal')).toBe(false);
  });
});
