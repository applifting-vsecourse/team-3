import {
  defaultNickname,
  fullName,
  nameProblem,
  nicknameProblem,
  splitName,
  trimName,
} from '@/shared/auth/domain/name-policy';
import { APIError } from 'better-auth/api';

const invalidName = (message: string): APIError =>
  APIError.from('BAD_REQUEST', { code: 'INVALID_NAME', message });

/** #346: what a sign-up must have and the profile (#178) changes instead. */
export const NAME_FIELDS = ['firstName', 'lastName', 'nickname'] as const;

export const NAMES_IN_PROFILE =
  'Jméno, příjmení a přezdívku změníš v Upravit profil.';

/**
 * #153: BetterAuth takes any string as a name, so one with characters that
 * don't belong in a name (<, digits, emoji, control characters) or of the
 * wrong length is refused here — for the form and a direct API call alike.
 * 400 with the code `INVALID_NAME` and what's wrong in Czech. One of the
 * rules of the before-hook in better-auth.config.ts.
 *
 * #346: a sign-up has a first name, a surname and a nickname, each checked on
 * its own; its `name` is made from the first two (personNames below), so it
 * isn't checked. `update-user` changes none of them: the profile does, and
 * keeps `name` in step with the first name and surname.
 */
export const rejectInvalidNames = async (ctx: {
  path: string;
  body?: unknown;
}): Promise<void> => {
  const body = (ctx.body ?? {}) as Record<string, unknown>;
  if (ctx.path === '/update-user') {
    if (['name', ...NAME_FIELDS].some((field) => field in body)) {
      throw invalidName(NAMES_IN_PROFILE);
    }
    return;
  }
  if (ctx.path !== '/sign-up/email') return;
  const { firstName, lastName, nickname } = body;
  if (
    typeof firstName !== 'string' ||
    typeof lastName !== 'string' ||
    typeof nickname !== 'string'
  ) {
    throw invalidName('Vyplň jméno, příjmení a přezdívku.');
  }
  const problem =
    nameProblem(firstName, 'firstName') ??
    nameProblem(lastName, 'lastName') ??
    nicknameProblem(nickname);
  if (problem) throw invalidName(problem);
};

type SavedNames = {
  name: string;
  firstName: string;
  lastName: string;
  nickname: string;
};

/**
 * #346: the names every new account is saved with. A sign-up brings a first
 * name, a surname and a nickname (checked above) and its `name` is made from
 * them. An account from Google (#154) brings a first name and a surname, or
 * only a name (split like the migration splits existing ones), and gets its
 * first name as the nickname, changeable in the profile.
 */
export const personNames = (user: {
  name?: unknown;
  firstName?: unknown;
  lastName?: unknown;
  nickname?: unknown;
}): SavedNames | undefined => {
  const given =
    typeof user.firstName === 'string' && user.firstName.trim()
      ? {
          firstName: trimName(user.firstName),
          lastName:
            typeof user.lastName === 'string' ? trimName(user.lastName) : '',
        }
      : typeof user.name === 'string'
        ? splitName(user.name)
        : undefined;
  if (!given) return undefined;
  const nickname =
    typeof user.nickname === 'string' && user.nickname.trim()
      ? trimName(user.nickname)
      : defaultNickname(given.firstName, given.lastName);
  return {
    ...given,
    name: fullName(given.firstName, given.lastName),
    nickname,
  };
};

/**
 * #199: the database hook that saves a name without the spaces around it, for
 * every account BetterAuth writes — an e-mail sign-up, Google (#154) and
 * `update-user` alike. The before-hook above has checked the name already;
 * the profile (#178) saves through Prisma and trims with the same trimName.
 */
export const trimSavedName = async (user: {
  name?: unknown;
}): Promise<{ data: { name: string } } | undefined> => {
  if (typeof user.name !== 'string') return undefined;
  const name = trimName(user.name);
  return name === user.name ? undefined : { data: { name } };
};
