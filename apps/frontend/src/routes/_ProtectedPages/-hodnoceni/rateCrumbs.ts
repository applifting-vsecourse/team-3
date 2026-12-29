import { ROUTES } from "@/app/routes"
import type { Crumb } from "@/components/Breadcrumbs/Breadcrumbs"

/**
 * Where rating sits (N27, Figma C-03ed, D-05d): Moje › Proběhlé — the page itself is the title
 * under them. Not the event: a former member of its group gets a 403 on its detail (#315).
 */
export const RATE_CRUMBS: Crumb[] = [
  { label: "Moje", to: ROUTES.myEvents },
  { label: "Proběhlé", to: ROUTES.myEvents, search: { tab: "probehle" } },
]
