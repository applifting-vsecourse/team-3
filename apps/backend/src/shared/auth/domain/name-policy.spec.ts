import {
  defaultNickname,
  FALLBACK_NAME,
  fullName,
  initialNickname,
  nameProblem,
  nicknameProblem,
  signUpNames,
  splitName,
  toValidName,
  trimName,
} from './name-policy';

describe('nameProblem (#153)', () => {
  it('accepts names with diacritics, a hyphen, an apostrophe and a dot', () => {
    for (const name of [
      'Jo',
      'Jana Malá',
      'Žofie Řeháková-Štěpánková',
      "Seán O'Connor",
      'D’Artagnan',
      'J. R. R. Tolkien',
      'Zoë Ångström',
      'Ольга',
      // é typed as e + a combining accent
      'Renée',
      'a'.repeat(60),
    ]) {
      expect(nameProblem(name)).toBeNull();
    }
  });

  it('names the character that does not belong', () => {
    expect(nameProblem('Jana <script>')).toBe(
      'Znak „<“ do jména nepatří. Jméno může obsahovat jen písmena, mezery, pomlčky, apostrofy a tečky.',
    );
    expect(nameProblem('Jana > Petr')).toMatch(/^Znak „>“/);
    expect(nameProblem('Petr2')).toMatch(/^Znak „2“/);
    expect(nameProblem('Jana 😀')).toMatch(/^Znak „😀“/);
    expect(nameProblem('Jana_Malá')).toMatch(/^Znak „_“/);
  });

  it('refuses control and invisible characters without quoting them', () => {
    for (const name of [
      'Jana\nMalá',
      'Jana\tMalá',
      'Jana\u0000',
      'Jana‍Malá',
      'Jana Malá',
    ]) {
      expect(nameProblem(name)).toMatch(/^Jméno obsahuje neviditelný znak/);
    }
  });

  it('wants 1 to 60 characters, not counting the spaces around', () => {
    expect(nameProblem('')).toBe('Vyplň jméno.');
    // one letter is a whole name in some languages (QA-A033)
    expect(nameProblem(' J ')).toBeNull();
    expect(nameProblem('O', 'lastName')).toBeNull();
    expect(nameProblem('a'.repeat(61))).toBe('Jméno může mít nejvýš 60 znaků.');
    // characters, not UTF-16 units: 60 letters with a háček are fine
    expect(nameProblem('ř'.repeat(60))).toBeNull();
  });

  it('wants a letter, not just punctuation', () => {
    expect(nameProblem('--')).toBe('Jméno musí obsahovat aspoň jedno písmeno.');
    expect(nameProblem(". '")).toBe(
      'Jméno musí obsahovat aspoň jedno písmeno.',
    );
  });
});

describe('trimName (#199)', () => {
  it('leaves out the spaces around the name, not the ones inside', () => {
    expect(trimName('  Jana Malá ')).toBe('Jana Malá');
    expect(trimName('Anna  Marie')).toBe('Anna  Marie');
    expect(trimName('   ')).toBe('');
  });
});

describe('toValidName (#154)', () => {
  it('keeps a name that passes as it is', () => {
    expect(toValidName('Žofie Řeháková-Štěpánková')).toBe(
      'Žofie Řeháková-Štěpánková',
    );
  });

  it("leaves out what doesn't belong in a name and cuts it to 60 characters", () => {
    expect(toValidName('Jan Novák 2')).toBe('Jan Novák');
    expect(toValidName('  Jan Novák  ')).toBe('Jan Novák');
    expect(toValidName('Jana 😀 Malá')).toBe('Jana Malá');
    expect(toValidName(`${'a'.repeat(59)} Novák`)).toBe('a'.repeat(59));
    expect(nameProblem(toValidName('<b>Petr</b>'))).toBeNull();
  });

  it('falls back to „Bez jména“ when nothing usable is left', () => {
    expect(toValidName('12345')).toBe(FALLBACK_NAME);
    expect(toValidName('😀')).toBe(FALLBACK_NAME);
    expect(toValidName(undefined)).toBe(FALLBACK_NAME);
    expect(nameProblem(FALLBACK_NAME)).toBeNull();
  });
});

describe('nameProblem for a surname (#346)', () => {
  it('says „Příjmení“ in its messages', () => {
    expect(nameProblem(' ', 'lastName')).toBe('Vyplň příjmení.');
    expect(nameProblem('Nová2', 'lastName')).toBe(
      'Znak „2“ do příjmení nepatří. Příjmení může obsahovat jen písmena, mezery, pomlčky, apostrofy a tečky.',
    );
  });
});

describe('nicknameProblem (#346)', () => {
  it('accepts what a name may have, and digits and an underscore', () => {
    for (const nickname of [
      'Péťa',
      'Petra N.',
      'Péťa_92',
      "O'Neil",
      'a'.repeat(30),
    ]) {
      expect(nicknameProblem(nickname)).toBeNull();
    }
  });

  it('names the character that does not belong', () => {
    expect(nicknameProblem('Jana <3')).toBe(
      'Znak „<“ do přezdívky nepatří. Přezdívka může obsahovat jen písmena, číslice, mezery, pomlčky, podtržítka, apostrofy a tečky.',
    );
    expect(nicknameProblem('Jana	Malá')).toMatch(
      /^Přezdívka obsahuje neviditelný znak/,
    );
  });

  it('wants 2 to 30 characters and a letter', () => {
    expect(nicknameProblem(' J ')).toBe('Přezdívka musí mít aspoň 2 znaky.');
    expect(nicknameProblem('a'.repeat(31))).toBe(
      'Přezdívka může mít nejvýš 30 znaků.',
    );
    expect(nicknameProblem('92')).toBe(
      'Přezdívka musí obsahovat aspoň jedno písmeno.',
    );
  });
});

describe('full name, split and nicknames (#346)', () => {
  it('joins a first name and a surname, which may be empty', () => {
    expect(fullName(' Jana ', ' Malá ')).toBe('Jana Malá');
    expect(fullName('Jana', '')).toBe('Jana');
  });

  it('splits like the migration: first word, then the rest', () => {
    expect(splitName(' Anna Marie de la Cruz ')).toEqual({
      firstName: 'Anna',
      lastName: 'Marie de la Cruz',
    });
    expect(splitName('Jan')).toEqual({ firstName: 'Jan', lastName: '' });
    expect(splitName(FALLBACK_NAME)).toEqual({
      firstName: FALLBACK_NAME,
      lastName: '',
    });
  });

  it('gives the first name and the initial of the surname, as the migration does', () => {
    expect(initialNickname('Petra', 'Nováková')).toBe('Petra N.');
    expect(initialNickname('Žofie', 'řeháková')).toBe('Žofie Ř.');
    expect(initialNickname('Jan', '')).toBe('Jan');
    // the first letter, not a leading apostrophe, hyphen or dot
    expect(initialNickname('Gerard', "'t Hooft")).toBe('Gerard T.');
    expect(initialNickname('Jana', '-Nová')).toBe('Jana N.');
    expect(initialNickname('Jana', '.')).toBe('Jana');
    // an accent typed apart stays with its letter
    expect(initialNickname('Jan', 'Řehák')).toBe('Jan Ř.');
    expect(initialNickname('Jan', 'ďáblík')).toBe('Jan Ď.');
    expect([...initialNickname('a'.repeat(40), 'Nová')]).toHaveLength(30);
  });

  it('defaults to the first name, cut to 30 characters', () => {
    expect(defaultNickname(' Jana ')).toBe('Jana');
    expect(defaultNickname('ř'.repeat(40))).toBe('ř'.repeat(30));
  });

  it('a one-letter first name gets the initial or a dot, so it passes the rule (QA-A082)', () => {
    expect(defaultNickname('J', 'nováková')).toBe('J N.');
    expect(defaultNickname('J')).toBe('J.');
    expect(nicknameProblem(defaultNickname('J'))).toBeNull();
    expect(nicknameProblem(defaultNickname('J', 'Nová'))).toBeNull();
  });

  it('makes all of them from a name for sign-ups made on the server', () => {
    expect(signUpNames('Petra Nováková')).toEqual({
      name: 'Petra Nováková',
      firstName: 'Petra',
      lastName: 'Nováková',
      nickname: 'Petra N.',
    });
  });
});
