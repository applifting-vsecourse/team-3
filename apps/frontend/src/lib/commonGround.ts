/**
 * „Co vás spojuje“ (#608): what two people have in common, as the Najdi parťáka card (#473, #555)
 * and the public profile both say it. Only counts, never who or which: the friend list isn't
 * public, and a count of one friend would name them (the API sends null below two).
 */

/**
 * „3 společní přátelé“, „5 společných přátel“ (#473): the 2–4 form only for exactly 2, 3 and 4,
 * genitive plural otherwise (21, 22, 25 alike). The API never sends less than two.
 */
export function mutualFriendsLabel(count: number): string {
  return `${count} ${count >= 2 && count <= 4 ? "společní přátelé" : "společných přátel"}`
}

/**
 * „Společně na 1 akci“, „Společně na 3 akcích“ (PO 29. 11.): the locative has one plural form,
 * so only exactly 1 is singular (21 is „na 21 akcích“). Gender-neutral, unlike „Byli jste
 * spolu“ (DESIGN.md › Copy). Nothing at zero: the line shows only from one.
 */
export function sharedEventsLabel(count: number): string {
  return `Společně na ${count} ${count === 1 ? "akci" : "akcích"}`
}

/**
 * The profile's one line „2 společní přátelé · Společně na 1 akci“ (#608): each part only when
 * there is one, null when neither is, so no empty line stays in the band.
 */
export function commonGroundLine(
  mutualFriendsCount: number | null,
  sharedEventsCount: number | null,
): string | null {
  const parts = [
    mutualFriendsCount !== null && mutualFriendsCount >= 2
      ? mutualFriendsLabel(mutualFriendsCount)
      : null,
    sharedEventsCount !== null && sharedEventsCount >= 1
      ? sharedEventsLabel(sharedEventsCount)
      : null,
  ].filter((part) => part !== null)
  return parts.length ? parts.join(" · ") : null
}
