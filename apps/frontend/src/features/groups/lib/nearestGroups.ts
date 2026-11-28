import type { Locality } from "@/lib/catalog/catalogSchemas"
import { distanceKm } from "@/lib/distance"

import type { Group } from "@/features/groups/api/groupSchemas"

/** As /akce's „Nejbližší akce“ (#299): enough to choose from, not a second list. */
export const NEAREST_GROUPS_SHOWN = 5

export type NearGroup = { group: Group; distanceKm: number }

/**
 * /skupiny with nothing in the chosen locality (#469): the groups of the whole country whose
 * locality is nearest to it, nearest first, each with its distance — measured between the
 * localities' centres, the only place a group has. Groups in a locality the catalog can't place
 * are left out. Empty when the chosen locality has no centre (Celé Česko).
 */
export function nearestGroups(
  groups: Group[],
  localities: Locality[],
  fromSlug: string,
  shown = NEAREST_GROUPS_SHOWN,
): NearGroup[] {
  const from = localities.find(({ slug }) => slug === fromSlug)
  if (!from) return []
  const byId = new Map(localities.map((locality) => [locality.id, locality]))
  return groups
    .flatMap((group) => {
      const at = byId.get(group.locality.id)
      return at ? [{ group, distanceKm: distanceKm(from, at) }] : []
    })
    .sort((a, b) => a.distanceKm - b.distanceKm || a.group.name.localeCompare(b.group.name, "cs"))
    .slice(0, shown)
}
