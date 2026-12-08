import { personName } from './person-name';

const petra = { id: 'petra', nickname: 'Petra N.', name: 'Petra Nováková' };

describe('personName (#346)', () => {
  it('gives everyone the nickname', () => {
    expect(personName(petra, new Set())).toEqual({
      nickname: 'Petra N.',
      fullName: null,
    });
  });

  it('gives the full name only to whom the person is close', () => {
    expect(personName(petra, new Set(['petra']))).toEqual({
      nickname: 'Petra N.',
      fullName: 'Petra Nováková',
    });
  });
});
