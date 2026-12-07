import type { QuickPick } from "@/features/events/lib/eventsSearch"
import { weekendLabel } from "@/features/events/lib/homeCopy"

type PickCopyContext = {
  /** The list's locality by name; undefined for Celé Česko or while the catalog loads. */
  localityName: string | undefined
  isWholeCountry: boolean
  /** An okolí set by hand, which „Všechny akce“ keeps (#328). */
  okoli: string | undefined
  now: Date
}

/**
 * The line under each option of „Rychlé filtry“ (#349, Figma A-02r, A-02rd): what the pick shows,
 * in the words of the landing page's section of the same name (A-01d), so the two never disagree.
 * A pick always lists upcoming events (pickSearch drops Proběhlé and a map area).
 */
export function pickOptionDescription(
  pick: QuickPick | undefined,
  { localityName, isWholeCountry, okoli, now }: PickCopyContext,
): string {
  switch (pick) {
    case undefined: {
      if (isWholeCountry) return "Všechny nadcházející akce v celém Česku"
      if (!localityName) return "Všechny nadcházející akce"
      const reach = okoli ? ` a okolí do ${okoli} km` : ""
      return `Všechny nadcházející akce v lokalitě ${localityName}${reach}`
    }
    case "tady-chybis":
      return "Těmhle akcím ještě chybí lidi do minima"
    case "tento-vikend":
      return weekendLabel(now)
    case "podle-zajmu":
      return "Aktivity z tvého profilu a z akcí, na které chodíš"
    case "kousek-od-tebe":
      return localityName ? `Nejblíž ke středu lokality ${localityName}` : "Nejbližší akce"
    case "od-hodnocenych":
      return "Pořádají je lidi a skupiny s průměrem aspoň 4,5 z nejméně 3 hodnocení"
  }
}
