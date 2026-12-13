import { ROUTES } from "@/app/routes"
import { PRAGUE_TZ } from "@/lib/time"

/** The invite link's page (#352), where signing in or up comes back to. */
export const groupInvitePath = (code: string): string =>
  ROUTES.groupInvite.replace("$code", encodeURIComponent(code))

/** Why a group's invite leads nowhere, when the group isn't known: a made-up code, or it's gone. */
export const GROUP_INVITE_INVALID =
  "Pozvánka vypršela, už ji někdo použil, anebo ten, kdo ji poslal, už skupinu nespravuje. Popros správce skupiny o novou."

/**
 * A real invite of a group that is still there, used up or expired (#742): one person joins
 * through each, so the rest of a chat it went to asks to join on the group's page.
 */
export const GROUP_INVITE_SPENT =
  "Přes každou pozvánku se přidá jen jeden člověk a platí 7 dní, takže tahle už neplatí. Na stránce skupiny uvidíš, jestli se dá požádat o členství, nebo popros správce o novou pozvánku."

/** „Platí do 18. 12. v 14:30“ — when the invite stops working, in Prague time. */
export const inviteValidUntil = (expiresAt: Date): string => {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("cs-CZ", { ...options, timeZone: PRAGUE_TZ }).format(expiresAt)
  return `Platí do ${part({ day: "numeric", month: "numeric" })} v ${part({ hour: "2-digit", minute: "2-digit" })}`
}

/**
 * Whether the invite page says „Pozvánka už neplatí“ at once. Only to a visitor: signed in, a code
 * the lookup no longer finds (used up, expired) still goes to the accept, which lands a member it
 * already let in on their group (review #631) and answers anyone else with the 404 that shows the
 * same page (QA-A095). `invite` is undefined when the lookup failed.
 */
export const isInviteInvalidAtOnce = (
  invite: { isUsable: boolean } | undefined,
  isSignedIn: boolean,
): boolean => invite?.isUsable === false && !isSignedIn
