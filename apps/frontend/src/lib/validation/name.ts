import { z } from "zod"

/**
 * #153, the same rule as the API's (shared/auth/domain/name-policy.ts): a name
 * has 1 to 60 characters (QA-A033) — letters with their diacritics, a space, a hyphen,
 * an apostrophe and a dot. #346: a surname too, and a nickname (below).
 */
export const NAME_MIN_LENGTH = 1
export const NAME_MAX_LENGTH = 60

// A decomposed accent comes as a separate mark; the apostrophe straight, or
// curly as phones type it.
const ALLOWED = /^[\p{L}\p{M} '’.-]$/u
const LETTER = /\p{L}/u
// Characters a message can't show in quotes: control and format characters
// (a tab, a new line, a zero-width joiner) and spaces other than the plain one.
const INVISIBLE = /^[\p{C}\p{Z}]$/u

/** #346: which part of a name a message is about. */
export type NamePart = "firstName" | "lastName"

const PART_WORDS: Record<NamePart, { subject: string; of: string }> = {
  firstName: { subject: "Jméno", of: "jména" },
  lastName: { subject: "Příjmení", of: "příjmení" },
}

/**
 * What's wrong with a name (or, #346, a surname), in Czech, or null when it's
 * fine. The first character that doesn't belong is named, so it's clear what
 * to fix.
 */
export function nameProblem(name: string, part: NamePart = "firstName"): string | null {
  const { subject, of } = PART_WORDS[part]
  const allowed = `${subject} může obsahovat jen písmena, mezery, pomlčky, apostrofy a tečky.`
  const characters = [...name]
  const stray = characters.find((character) => !ALLOWED.test(character))
  if (stray !== undefined) {
    return INVISIBLE.test(stray)
      ? `${subject} obsahuje neviditelný znak, třeba tabulátor nebo konec řádku. ${allowed}`
      : `Znak „${stray}“ do ${of} nepatří. ${allowed}`
  }
  const length = [...name.trim()].length
  if (length < NAME_MIN_LENGTH) return `Vyplň ${subject.toLowerCase()}.`
  if (length > NAME_MAX_LENGTH) return `${subject} může mít nejvýš 60 znaků.`
  if (!LETTER.test(name)) return `${subject} musí obsahovat aspoň jedno písmeno.`
  return null
}

export const nameSchema = z
  .string()
  .trim()
  .min(1, "Vyplň jméno")
  .superRefine((name, ctx) => {
    const problem = nameProblem(name)
    if (problem) ctx.addIssue({ code: "custom", message: problem })
  })

/** #346: a surname, the same rule as a name. */
export const lastNameSchema = z
  .string()
  .trim()
  .min(1, "Vyplň příjmení")
  .superRefine((name, ctx) => {
    const problem = nameProblem(name, "lastName")
    if (problem) ctx.addIssue({ code: "custom", message: problem })
  })

/** #346: a nickname has 2 to 30 characters and need not be unique. */
export const NICKNAME_MIN_LENGTH = 2
export const NICKNAME_MAX_LENGTH = 30

// What a name may have, and digits and an underscore on top („Péťa_92“)
const NICKNAME_ALLOWED = /^[\p{L}\p{M}\p{Nd} '’._-]$/u
const NICKNAME_RULE =
  "Přezdívka může obsahovat jen písmena, číslice, mezery, pomlčky, podtržítka, apostrofy a tečky."

/** #346: what's wrong with a nickname, in Czech, or null when it's fine. */
export function nicknameProblem(nickname: string): string | null {
  const stray = [...nickname].find((character) => !NICKNAME_ALLOWED.test(character))
  if (stray !== undefined) {
    return INVISIBLE.test(stray)
      ? `Přezdívka obsahuje neviditelný znak, třeba tabulátor nebo konec řádku. ${NICKNAME_RULE}`
      : `Znak „${stray}“ do přezdívky nepatří. ${NICKNAME_RULE}`
  }
  const length = [...nickname.trim()].length
  if (length < NICKNAME_MIN_LENGTH) return "Přezdívka musí mít aspoň 2 znaky."
  if (length > NICKNAME_MAX_LENGTH) return "Přezdívka může mít nejvýš 30 znaků."
  if (!LETTER.test(nickname)) return "Přezdívka musí obsahovat aspoň jedno písmeno."
  return null
}

export const nicknameSchema = z
  .string()
  .trim()
  .min(1, "Vyplň přezdívku")
  .superRefine((nickname, ctx) => {
    const problem = nicknameProblem(nickname)
    if (problem) ctx.addIssue({ code: "custom", message: problem })
  })

/** #346: who sees what, said under the nickname in the sign-up and the profile. */
export const NICKNAME_DESCRIPTION =
  "Pod přezdívkou tě uvidí všichni. Celé jméno jen přátelé, organizátoři akcí, na které se hlásíš, a správci tvých skupin."
