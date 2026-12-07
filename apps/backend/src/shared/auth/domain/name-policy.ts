/**
 * #153: a name has 1 to 60 characters (the messages below say so in words). One letter is a
 * whole name in some languages (Vietnamese „Ý“, the Korean surname „O“; GOV.UK: „don't set a
 * minimum length“, QA-A033).
 */
export const NAME_MIN_LENGTH = 1;
export const NAME_MAX_LENGTH = 60;

// Letters of any alphabet with their diacritics (a decomposed accent comes as
// a separate mark), a space, a hyphen, an apostrophe (straight, or curly as
// phones type it) and a dot. Nothing else: no digits, no <, no emoji.
const ALLOWED = /^[\p{L}\p{M} '’.-]$/u;
const LETTER = /\p{L}/u;
// Characters a message can't show in quotes: control and format characters
// (a tab, a new line, a zero-width joiner) and spaces other than the plain one.
const INVISIBLE = /^[\p{C}\p{Z}]$/u;

/** #346: which part of a name a message is about. */
export type NamePart = 'firstName' | 'lastName';

// The word in the messages, as a subject and after „do“
const PART_WORDS: Record<NamePart, { subject: string; of: string }> = {
  firstName: { subject: 'Jméno', of: 'jména' },
  lastName: { subject: 'Příjmení', of: 'příjmení' },
};

/**
 * What's wrong with a person's name (or, #346, their surname), in Czech for
 * the form, or null when it's fine. The first character that doesn't belong
 * is named, so it's clear what to fix. Leading and trailing spaces don't count
 * towards the length.
 */
export const nameProblem = (
  name: string,
  part: NamePart = 'firstName',
): string | null => {
  const { subject, of } = PART_WORDS[part];
  const allowed = `${subject} může obsahovat jen písmena, mezery, pomlčky, apostrofy a tečky.`;
  const characters = [...name];
  const stray = characters.find((character) => !ALLOWED.test(character));
  if (stray !== undefined) {
    return INVISIBLE.test(stray)
      ? `${subject} obsahuje neviditelný znak, třeba tabulátor nebo konec řádku. ${allowed}`
      : `Znak „${stray}“ do ${of} nepatří. ${allowed}`;
  }
  const length = [...name.trim()].length;
  if (length < NAME_MIN_LENGTH) return `Vyplň ${subject.toLowerCase()}.`;
  if (length > NAME_MAX_LENGTH) return `${subject} může mít nejvýš 60 znaků.`;
  if (!LETTER.test(name))
    return `${subject} musí obsahovat aspoň jedno písmeno.`;
  return null;
};

/** #346: a nickname has 2 to 30 characters and need not be unique. */
export const NICKNAME_MIN_LENGTH = 2;
export const NICKNAME_MAX_LENGTH = 30;

// What a name may have, and digits and an underscore on top („Péťa_92“)
const NICKNAME_ALLOWED = /^[\p{L}\p{M}\p{Nd} '’._-]$/u;
const NICKNAME_RULE =
  'Přezdívka může obsahovat jen písmena, číslice, mezery, pomlčky, podtržítka, apostrofy a tečky.';

/** #346: what's wrong with a nickname, in Czech, or null when it's fine. */
export const nicknameProblem = (nickname: string): string | null => {
  const stray = [...nickname].find(
    (character) => !NICKNAME_ALLOWED.test(character),
  );
  if (stray !== undefined) {
    return INVISIBLE.test(stray)
      ? `Přezdívka obsahuje neviditelný znak, třeba tabulátor nebo konec řádku. ${NICKNAME_RULE}`
      : `Znak „${stray}“ do přezdívky nepatří. ${NICKNAME_RULE}`;
  }
  const length = [...nickname.trim()].length;
  if (length < NICKNAME_MIN_LENGTH) return 'Přezdívka musí mít aspoň 2 znaky.';
  if (length > NICKNAME_MAX_LENGTH)
    return 'Přezdívka může mít nejvýš 30 znaků.';
  if (!LETTER.test(nickname))
    return 'Přezdívka musí obsahovat aspoň jedno písmeno.';
  return null;
};

/** #346: the full name as `User.name` keeps it, a surname may be empty. */
export const fullName = (firstName: string, lastName: string): string =>
  [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');

/**
 * #346: a nickname for whoever didn't choose one (Google, onboarding): the
 * first name, cut to 30 characters. A one-letter first name („J“ from Google)
 * is shorter than the nickname's minimum, so it gets the surname's initial
 * („J N.“) or a dot („J.“) — else the profile couldn't be saved until the
 * nickname is fixed (QA-A082).
 */
export const defaultNickname = (firstName: string, lastName = ''): string => {
  // NFC first: the cut never parts a letter from its accent typed apart
  const nickname = [...firstName.normalize('NFC').trim()]
    .slice(0, NICKNAME_MAX_LENGTH)
    .join('')
    .trim();
  if ([...nickname].length >= NICKNAME_MIN_LENGTH) return nickname;
  const withInitial = initialNickname(nickname, lastName);
  return withInitial === nickname ? `${nickname}.` : withInitial;
};

/**
 * #346: the nickname the migration gives existing accounts and the seed gives
 * test accounts: the first name and the initial of the surname („Petra N.“),
 * without a surname the first name alone. At most 30 characters.
 */
export const initialNickname = (
  firstName: string,
  lastName: string,
): string => {
  // the first letter, not the first character („'t Hooft“ → „T“, „-Nová“ → „N“), with its
  // accent even when typed apart (NFC joins „R“ and the háček into „Ř“)
  const initial = lastName
    .normalize('NFC')
    .match(/\p{L}\p{M}*/u)?.[0]
    .toLocaleUpperCase('cs');
  const first = firstName.normalize('NFC').trim();
  const nickname = initial ? `${first} ${initial}.` : first;
  return [...nickname].slice(0, NICKNAME_MAX_LENGTH).join('').trim();
};

/**
 * #346: what a sign-up made on the server sends (the seed, the auth and main
 * flow checks): the name split into a first name and surname, and the
 * nickname of initialNickname.
 */
export const signUpNames = (
  name: string,
): { name: string; firstName: string; lastName: string; nickname: string } => {
  const { firstName, lastName } = splitName(name);
  return {
    name: fullName(firstName, lastName),
    firstName,
    lastName,
    nickname: initialNickname(firstName, lastName),
  };
};

/**
 * #346: a full name split the way the migration splits the existing ones: the
 * first word is the first name, the rest the surname. FALLBACK_NAME stays
 * whole, it is no first name and surname.
 */
export const splitName = (
  name: string,
): { firstName: string; lastName: string } => {
  const trimmed = name.trim();
  if (trimmed === FALLBACK_NAME) return { firstName: trimmed, lastName: '' };
  const space = trimmed.indexOf(' ');
  return space === -1
    ? { firstName: trimmed, lastName: '' }
    : {
        firstName: trimmed.slice(0, space),
        lastName: trimmed.slice(space + 1).trim(),
      };
};

/**
 * #199: the name as it is saved — without the spaces around it, however it
 * came (the form, a direct API call, Google). Checked with nameProblem first,
 * so only plain spaces can be left at the ends; a name of spaces alone has
 * already been refused as too short, like an empty one.
 */
export const trimName = (name: string): string => name.trim();

/** #154: the name an account gets when its own one can't be made to pass. */
export const FALLBACK_NAME = 'Bez jména';

/**
 * A name that comes from elsewhere (a Google profile, #154) made to pass the
 * rule instead of refusing the sign-in: the characters that don't belong are
 * left out and the rest cut to 60 characters. One that still doesn't pass
 * (only digits or emoji) becomes FALLBACK_NAME, which can be changed later.
 */
export const toValidName = (name: string | undefined): string => {
  const kept = [...(name ?? '')]
    .filter((character) => ALLOWED.test(character))
    .join('')
    .replace(/ {2,}/g, ' ');
  const trimmed = trimName(kept);
  // characters, not UTF-16 units; the cut can end on a space, so trim again
  const cut = [...trimmed].slice(0, NAME_MAX_LENGTH).join('');
  const valid = trimName(cut);
  return nameProblem(valid) === null ? valid : FALLBACK_NAME;
};
