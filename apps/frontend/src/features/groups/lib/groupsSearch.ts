import { z } from "zod"

import {
  catalogSearchShape,
  hasCatalogFilters,
  toCatalogFilters,
  type Catalog,
} from "@/lib/catalog/catalogSearch"

import type { GroupFilters } from "@/features/groups/api/groupSchemas"

/** `?akce=nadchazejici`: „Jen s nadcházející akcí“ (#535). */
export const UPCOMING = "nadchazejici"

/**
 * Filters of /skupiny in the URL, like /akce: `?lokalita=praha-9&kategorie=hry&aktivita=florbal`,
 * the search `?q=vinohrady` and `?akce=nadchazejici` (#535). `?tab=moje` was the signed-in
 * user's „Moje“ (B-056); since #304 the page sends it to Moje › Skupiny.
 */
export const groupsSearchSchema = z.object({
  ...catalogSearchShape,
  // the search (#535) as on /akce; an empty one is no search, the API takes 100 characters
  q: z
    .string()
    .trim()
    .max(100)
    .transform((q) => q || undefined)
    .optional()
    .catch(undefined),
  akce: z.literal(UPCOMING).optional().catch(undefined),
  tab: z.enum(["moje"]).optional().catch(undefined),
})

export type GroupsSearch = z.infer<typeof groupsSearchSchema>

/** Whether the URL has a filter for „Zrušit vše“ to clear; a remembered locality is the page's to add (useLocality). */
export const hasActiveFilters = (search: GroupsSearch): boolean =>
  hasCatalogFilters(search) || search.q !== undefined || search.akce !== undefined

export const toGroupFilters = (search: GroupsSearch, catalog: Catalog): GroupFilters => ({
  ...toCatalogFilters(search, catalog),
  q: search.q,
  upcoming: search.akce === UPCOMING ? true : undefined,
})
