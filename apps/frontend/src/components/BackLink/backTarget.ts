// Where „back“ leads (N9, #187): the router remembers every history entry it resolved, by
// the entry's index, so the back link can name the page it really returns to — „Moje akce“
// when the user came from there, not a fixed „Akce“ — and point its href there, filters
// included (QA-02). After a reload the earlier entries are unknown and the link falls back
// to its fixed target.
export type HistoryEntry = {
  pathname: string
  /** The path with its search, e.g. `/akce?lokalita=praha-8`. */
  href: string
}

const entryByIndex = new Map<number, HistoryEntry>()

/** Called by the router on every resolved navigation; `href` defaults to the bare path. */
export function rememberHistoryEntry(
  index: number | undefined,
  pathname: string,
  href: string = pathname,
): void {
  if (index !== undefined) entryByIndex.set(index, { pathname, href })
}

/** The entry one step back from the entry at `index`, if this session saw it. */
export const previousEntry = (index: number | undefined): HistoryEntry | undefined =>
  index === undefined ? undefined : entryByIndex.get(index - 1)

/** For tests. */
export const forgetHistory = (): void => entryByIndex.clear()

const LABELS: [RegExp, string][] = [
  [/^\/$/, "Úvod"],
  [/^\/akce\/?$/, "Akce"],
  [/^\/moje\/akce\/?$/, "Moje akce"],
  [/^\/moje\/skupiny\/?$/, "Moje skupiny"],
  [/^\/skupiny\/?$/, "Skupiny"],
  [/^\/profil\/?$/, "Profil"],
  [/^\/profil\/pratele\/?$/, "Lidé, které znám"],
  [/^\/upozorneni\/?$/, "Upozornění"],
  [/^\/partaci\/?$/, "Najdi parťáka"],
  [/^\/akce\/[^/]+\/sprava\/?$/, "Správa akce"],
  [/^\/skupiny\/[^/]+\/sprava\/?$/, "Správa skupiny"],
  // after the fixed ones: „nova“ is a form, not a detail
  [/^\/akce\/(?!nova\/?$)[^/]+\/?$/, "Detail akce"],
  [/^\/skupiny\/(?!nova\/?$)[^/]+\/?$/, "Skupina"],
]

/** The back link's label for a page of the app, or undefined where „Zpět“ says it better. */
export function backLabel(pathname: string | undefined): string | undefined {
  if (pathname === undefined) return undefined
  return LABELS.find(([pattern]) => pattern.test(pathname))?.[1]
}
