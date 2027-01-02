import { plural } from "@/lib/plural"

import type { PublicProfile } from "@/features/users/api/publicProfile"

type Interest = PublicProfile["interests"][number]

/** How many of the shared interests the card names; the rest is „a další 4“. */
const INTERESTS_SHOWN = 3

/** What both of us picked, in the order of the person's profile. */
export function sharedInterests(theirs: Interest[], mine: { id: string }[]): Interest[] {
  const ids = new Set(mine.map(({ id }) => id))
  return theirs.filter(({ id }) => ids.has(id))
}

/** The ones the card names and how many more there are. */
export const shownInterests = (shared: Interest[]) => ({
  shown: shared.slice(0, INTERESTS_SHOWN),
  moreCount: Math.max(0, shared.length - INTERESTS_SHOWN),
})

/**
 * The card's big numbers, only those worth saying: events and interests from one, friends from
 * two, because a count of one friend would name them.
 */
export function commonNumbers(
  profile: Pick<PublicProfile, "mutualFriendsCount" | "sharedEventsCount">,
  sharedInterestsCount: number,
): { count: number; label: string }[] {
  const friends = profile.mutualFriendsCount ?? 0
  const events = profile.sharedEventsCount ?? 0
  return [
    ...(friends >= 2
      ? [
          {
            count: friends,
            label: plural(friends, "společný přítel", "společní přátelé", "společných přátel"),
          },
        ]
      : []),
    ...(events >= 1
      ? [
          {
            count: events,
            label: plural(events, "společná akce", "společné akce", "společných akcí"),
          },
        ]
      : []),
    ...(sharedInterestsCount >= 1
      ? [
          {
            count: sharedInterestsCount,
            label: plural(
              sharedInterestsCount,
              "společný zájem",
              "společné zájmy",
              "společných zájmů",
            ),
          },
        ]
      : []),
  ]
}

/** „3 pořádané akce“: the past ones, as many as „Pořádané akce“ lists; null with none. */
export const organizedEventsLabel = (count: number): string | null =>
  count > 0
    ? `${count} ${plural(count, "pořádaná akce", "pořádané akce", "pořádaných akcí")}`
    : null

/** What accepting changes. Who already sees the full name learns that theirs will be seen too. */
export const acceptingMeans = (isFullNameKnown: boolean): string =>
  isFullNameKnown
    ? "Když přijmeš, uvidí i tvoje celé jméno a oba uvidíte, na jaké akce se chystáte."
    : "Když přijmeš, uvidíte navzájem svoje celé jméno a na jaké akce se chystáte."
