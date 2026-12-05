import { ROUTES } from "@/app/routes"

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

/** The validity's chip: „1 den“, „7 dní“, „14 dní“. */
export const validDaysLabel = (days: number): string => (days === 1 ? "1 den" : `${days} dní`)

/** The limit's name for a screen reader: „Nejvýš 1 člověk“, „Nejvýš 5 lidí“. */
export const maxUsesLabel = (uses: number): string =>
  uses === 1 ? "Nejvýš 1 člověk" : `Nejvýš ${uses} lidí`

/** How much of the link's limit is gone, without anyone's gender: „Využito 3 z 10 míst“. */
export const inviteUseLine = (useCount: number, maxUses: number): string =>
  `Využito ${useCount} z ${maxUses} ${maxUses === 1 ? "místa" : "míst"}`
