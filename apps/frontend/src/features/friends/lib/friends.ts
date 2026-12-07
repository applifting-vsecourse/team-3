import { z } from "zod"

import type { FriendLists, FriendPerson } from "@/features/friends/api/friendsSchemas"

/**
 * The chip in the URL (#307, Figma B-09, B-09a): `?tab=pratele` or `?tab=zadosti` — the
 * upozornění of #86 will lead to the requests. Without one the page picks (`initialFriendsTab`).
 */
export const friendsSearchSchema = z.object({
  tab: z.enum(["pratele", "zadosti"]).optional().catch(undefined),
})
export type FriendsTab = NonNullable<z.infer<typeof friendsSearchSchema>["tab"]>

/** Žádosti while a request waits for me — it waits for an answer — otherwise Přátelé (as #188). */
export const initialFriendsTab = (lists: FriendLists): FriendsTab =>
  lists.incoming.length > 0 ? "zadosti" : "pratele"

/**
 * The requests the chip „Žádosti“ counts: every one waiting in its tab, received and sent (QA-10).
 * Only the received ones read „Žádosti · 0“ above a sent request waiting there.
 */
export const pendingRequestCount = (lists: FriendLists): number =>
  lists.incoming.length + lists.outgoing.length

// „Novák“ finds „Nováková“, „cenek“ finds „Čeněk“: no case, no diacritics
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("cs")

/**
 * Whether the friend's nickname or full name (#346) holds what was typed; nothing typed holds
 * everyone.
 */
export const matchesName = (person: FriendPerson, query: string): boolean =>
  [person.nickname, person.fullName ?? ""].some((name) => fold(name).includes(fold(query.trim())))

/** „Volejbal · Běh“: the second line of a person's row (Figma Person row). */
export const interestsLine = (person: FriendPerson): string =>
  person.interests.map((interest) => interest.name).join(" · ")

/** „1 žádost“, „4 žádosti“, „5 žádostí o přátelství“: the request row on Můj profil (N46). */
export const requestsLabel = (count: number): string =>
  `${count} ${count === 1 ? "žádost" : count >= 2 && count <= 4 ? "žádosti" : "žádostí"} o přátelství`

/**
 * Who asks, under the count (N46, Figma B-05 · Přátelé): „Tomáš“, „Tomáš a Adam“, „Tomáš, Adam a
 * Klára“, past three the first two and „a další 2“.
 */
export const requestNames = (names: string[]): string => {
  if (names.length <= 3) {
    return names.length <= 1
      ? (names[0] ?? "")
      : `${names.slice(0, -1).join(", ")} a ${names[names.length - 1]}`
  }
  return `${names.slice(0, 2).join(", ")} a další ${names.length - 2}`
}
