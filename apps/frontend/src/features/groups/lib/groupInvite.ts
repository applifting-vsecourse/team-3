import { ROUTES } from "@/app/routes"

import {
  INVITE_MAX_HOURS,
  INVITE_MAX_USES,
  INVITE_MIN_HOURS,
  INVITE_MIN_USES,
  type InviteLinkOptions,
} from "@/features/groups/api/groupInviteSchemas"

/** The invite link's page (#352), where signing in or up comes back to. */
export const groupInvitePath = (code: string): string =>
  ROUTES.groupInvite.replace("$code", encodeURIComponent(code))

/** Why a group's invite leads nowhere: replaced, revoked, expired, or the group is gone. */
export const GROUP_INVITE_INVALID =
  "Pozvánka vypršela, už se přes ni přidal plný počet lidí, správce ji zneplatnil nebo poslal novou, anebo ten, kdo ji vytvořil, už skupinu nespravuje. Popros správce skupiny o aktuální pozvánku."

/** „Platí do 19. 12.“ — the day the link stops working, in Prague time. */
export const inviteValidUntil = (expiresAt: Date): string =>
  `Platí do ${new Intl.DateTimeFormat("cs-CZ", {
    day: "numeric",
    month: "numeric",
    timeZone: "Europe/Prague",
  }).format(expiresAt)}`

const HOUR_MS = 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

/**
 * Until when a link works (#352): „Platí do 12. 12. v 18:00“, and once less than a day is left a
 * countdown, as a link may last only hours — „Vyprší za 3 h 10 min“, „Vyprší za 25 min“.
 */
export const inviteExpiryLine = (expiresAt: Date, now: Date): string => {
  const left = expiresAt.getTime() - now.getTime()
  if (left >= 24 * HOUR_MS) {
    const parts = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat("cs-CZ", { ...options, timeZone: "Europe/Prague" }).format(expiresAt)
    return `Platí do ${parts({ day: "numeric", month: "numeric" })} v ${parts({ hour: "2-digit", minute: "2-digit" })}`
  }
  if (left < MINUTE_MS) return "Vyprší za chvíli"
  const hours = Math.floor(left / HOUR_MS)
  const minutes = Math.floor((left % HOUR_MS) / MINUTE_MS)
  if (hours === 0) return `Vyprší za ${minutes} min`
  return minutes === 0 ? `Vyprší za ${hours} h` : `Vyprší za ${hours} h ${minutes} min`
}

/** Soonest to expire first, as Figma D-07ld lists them: what needs doing comes first. */
export const bySoonestExpiry = <T extends { expiresAt: Date }>(links: readonly T[]): T[] =>
  [...links].sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())

export type ValidityUnit = "hours" | "days"

/** The new link's form as typed: how long (a number and its unit) and how many people. */
export type LinkForm = { amount: string; unit: ValidityUnit; uses: string }

export const DEFAULT_LINK_FORM: LinkForm = { amount: "7", unit: "days", uses: "10" }

const wholeNumber = (text: string): number | null => {
  const trimmed = text.trim()
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null
}

/**
 * The form checked as the API checks it (1 hour to 14 days, 1–50 people): the options to send,
 * or what is wrong with each field.
 */
export function parseLinkForm(
  form: LinkForm,
): { ok: true; options: InviteLinkOptions } | { ok: false; validity?: string; uses?: string } {
  const amount = wholeNumber(form.amount)
  const hours = amount === null ? null : form.unit === "days" ? amount * 24 : amount
  const uses = wholeNumber(form.uses)
  const validity =
    hours === null || hours < INVITE_MIN_HOURS || hours > INVITE_MAX_HOURS
      ? "Zadej celé číslo: 1 hodina až 14 dní."
      : undefined
  const usesError =
    uses === null || uses < INVITE_MIN_USES || uses > INVITE_MAX_USES
      ? "Zadej celé číslo od 1 do 50."
      : undefined
  if (validity || usesError || hours === null || uses === null) {
    return { ok: false, validity, uses: usesError }
  }
  return { ok: true, options: { validHours: hours, maxUses: uses } }
}

/** How much of the link's limit is gone, without anyone's gender: „Využito 3 z 10 míst“. */
export const inviteUseLine = (useCount: number, maxUses: number): string =>
  `Využito ${useCount} z ${maxUses} ${maxUses === 1 ? "místa" : "míst"}`

/**
 * „přidá se přes něj nejvýš 1 člověk“, „přidají se přes něj nejvýš 3 lidé“, „přidá se přes něj
 * nejvýš 10 lidí“: the verb and the noun agree with the number, as Czech wants.
 */
export const maxUsesSentence = (maxUses: number): string =>
  maxUses === 1
    ? "přidá se přes něj nejvýš 1 člověk"
    : maxUses >= 2 && maxUses <= 4
      ? `přidají se přes něj nejvýš ${maxUses} lidé`
      : `přidá se přes něj nejvýš ${maxUses} lidí`

/**
 * Whether the invite page says „Pozvánka už neplatí“ at once. Only to a visitor: signed in, a code
 * the lookup no longer finds (used up, expired, revoked) still goes to the accept, which lands a
 * member it already let in on their group (review #631) and answers anyone else with the 404
 * that shows the same page (QA-A095). `invite` is null for no such invite, undefined when the
 * lookup failed.
 */
export const isInviteInvalidAtOnce = (invite: unknown, isSignedIn: boolean): boolean =>
  invite === null && !isSignedIn
