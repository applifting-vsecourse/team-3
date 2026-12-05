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
  "Pozvánka vypršela, už se přes ni přidal plný počet lidí, nebo ji správce zneplatnil či nahradil novou. Popros správce skupiny o aktuální pozvánku."

/** „Platí do 19. 12.“ — the day the link stops working, in Prague time. */
export const inviteValidUntil = (expiresAt: Date): string =>
  `Platí do ${new Intl.DateTimeFormat("cs-CZ", {
    day: "numeric",
    month: "numeric",
    timeZone: "Europe/Prague",
  }).format(expiresAt)}`

/** „Platí do 12. 12. v 18:00“ — a link may last only hours, so with the time, in Prague time. */
export const inviteValidUntilTime = (expiresAt: Date): string => {
  const parts = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("cs-CZ", { ...options, timeZone: "Europe/Prague" }).format(expiresAt)
  return `Platí do ${parts({ day: "numeric", month: "numeric" })} v ${parts({ hour: "2-digit", minute: "2-digit" })}`
}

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
