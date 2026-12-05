import { ROUTES } from "@/app/routes"

/** The invite link's page (#352), where signing in or up comes back to. */
export const groupInvitePath = (code: string): string =>
  ROUTES.groupInvite.replace("$code", encodeURIComponent(code))

/** Why a group's invite leads nowhere: replaced, revoked, expired, or the group is gone. */
export const GROUP_INVITE_INVALID =
  "Odkaz vypršel, správce ho zneplatnil, nebo ho nahradil nový. Popros správce skupiny o aktuální odkaz."

/** „Platí do 19. 12.“ — the day the link stops working, in Prague time. */
export const inviteValidUntil = (expiresAt: Date): string =>
  `Platí do ${new Intl.DateTimeFormat("cs-CZ", {
    day: "numeric",
    month: "numeric",
    timeZone: "Europe/Prague",
  }).format(expiresAt)}`
