import { ROUTES } from "@/app/routes"
import type { Crumb } from "@/components/Breadcrumbs/Breadcrumbs"

/** Above the pages under the profile: its edit form and the settings. */
export const PROFILE_CRUMBS: Crumb[] = [{ label: "Můj profil", to: ROUTES.profile }]

/** Above Lidé, které znám: the profile's tab that leads there. */
export const FRIENDS_CRUMBS: Crumb[] = [
  { label: "Můj profil", to: ROUTES.profile, search: { zalozka: "pratele" } },
]
