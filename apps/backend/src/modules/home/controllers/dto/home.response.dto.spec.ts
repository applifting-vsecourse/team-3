import { HomeResponseDto } from './home.response.dto';

describe('HomeResponseDto.fromDomain', () => {
  it('passes isRandom of „Podle tvých zájmů“ on, and nothing for the other sections (QA-A221)', () => {
    const dto = HomeResponseDto.fromDomain(
      {
        locality: null,
        isWidened: false,
        hasLocalityEvents: true,
        sections: [
          { key: 'interests', events: [], isRandom: true },
          { key: 'missing', events: [] },
        ],
      } as never,
      new Set(),
    );

    expect(dto.sections[0]).toMatchObject({ key: 'interests', isRandom: true });
    expect(dto.sections[1]).not.toHaveProperty('isRandom');
  });
});
