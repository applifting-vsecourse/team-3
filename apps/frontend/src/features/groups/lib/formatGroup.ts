import { PRAGUE_TZ } from "@/lib/time"

import type { GroupType } from "@/features/groups/api/groupSchemas"

/** "1 člen", "3 členové", "5 členů" — approved members only. */
export function memberCountLabel(count: number): string {
  if (count === 1) return "1 člen"
  if (count >= 2 && count <= 4) return `${count} členové`
  return `${count} členů`
}

/** "1 skupina", "3 skupiny", "9 skupin" */
export function groupCountLabel(count: number): string {
  if (count === 1) return "1 skupina"
  if (count >= 2 && count <= 4) return `${count} skupiny`
  return `${count} skupin`
}

/**
 * Button of a filter panel: "Zobrazit 1 skupinu", "Zobrazit 3 skupiny", "Zobrazit 9 skupin";
 * "Zobrazit skupiny" until the count for the current choice is known.
 */
export function showGroupsLabel(count: number | undefined): string {
  if (count === undefined) return "Zobrazit skupiny"
  if (count === 1) return "Zobrazit 1 skupinu"
  if (count >= 2 && count <= 4) return `Zobrazit ${count} skupiny`
  return `Zobrazit ${count} skupin`
}

/** On a card (Figma: Group card/List). */
export const GROUP_TYPE_SHORT: Record<GroupType, string> = {
  public: "Veřejná – přidáš se rovnou",
  closed: "Neveřejná – žádost o členství",
}

/**
 * On a card of a group the viewer is in or asked to join (QA-05): just the type, the call to
 * join is done.
 */
export const GROUP_TYPE_NAME: Record<GroupType, string> = {
  public: "Veřejná",
  closed: "Neveřejná",
}

/**
 * „Moje“ (Figma A-07m): the type line, or that my request waits. Whether I
 * run the group or am a member is the section it is in (Spravuju / Jsem členem).
 */
export function myGroupTypeLabel(group: {
  type: GroupType
  membership: { status: "active" | "pending" }
}): string {
  if (group.membership.status === "pending") return "Neveřejná – žádost čeká na schválení"
  return GROUP_TYPE_SHORT[group.type]
}

/** Card facts: „Florbal · Praha 9 · 8 členů“ */
export const groupFacts = (group: {
  activity: { name: string }
  locality: { name: string }
  memberCount: number
}): string =>
  `${group.activity.name} · ${group.locality.name} · ${memberCountLabel(group.memberCount)}`

/** What the type's icon in the band says (Figma A-08fn, D-07n): its name and how one gets in. */
export function groupTypeHint(
  group: { type: GroupType; recruitingPaused?: boolean },
  isAdmin: boolean,
): { name: string; description: string } {
  const isClosed = group.type === "closed"
  return {
    name: isClosed ? "Neveřejná skupina" : "Veřejná skupina",
    // paused: no „přidá se jedním klepnutím“ next to „nenabírá“
    description: group.recruitingPaused
      ? "Teď nenabírá nové členy."
      : !isClosed
        ? "Kdokoli se přidá jedním klepnutím."
        : isAdmin
          ? "Žádosti schvaluješ ty."
          : "Správce schvaluje žádosti o členství.",
  }
}

const announcementTimeFormat = new Intl.DateTimeFormat("cs-CZ", {
  // a group meets in Prague, so its announcements are in Prague time wherever the browser is
  timeZone: PRAGUE_TZ,
  weekday: "short",
  day: "numeric",
  month: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

/** When an announcement was sent (Figma A-08e): "čt 22. 10. v 20:10". */
export function formatAnnouncementTime(date: Date): string {
  const parts = announcementTimeFormat.formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ""
  return `${get("weekday")} ${get("day")}. ${get("month")}. v ${get("hour")}:${get("minute")}`
}

/**
 * Who gets an announcement (Figma D-08): every active member, the admin
 * writing it included (`memberCount`).
 */
export function announcementRecipientsLabel(memberCount: number): string {
  if (memberCount <= 1) {
    return "Ve skupině zatím nikdo další není. E-mail přijde jen tobě a oznámení zůstane na stránce skupiny pro nové členy."
  }
  return `Oznámení přijde e-mailem všem ${memberCount} aktivním členům a uvidí ho na stránce skupiny. Čekající žadatelé ho nedostanou.`
}

/** Under the text (Figma D-08): what is left of today's limit; „oznámení“ is the same in every count. */
export function remainingAnnouncementsLabel(remaining: number): string {
  if (remaining <= 0) return "Dnes už skupině další oznámení poslat nemůžeš. Zkus to zítra."
  return `Dnes můžeš skupině poslat ještě ${remaining} oznámení.`
}
