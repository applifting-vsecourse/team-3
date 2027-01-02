import { ROUTES } from "@/app/routes"
import type { Crumb } from "@/components/Breadcrumbs/Breadcrumbs"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"

/** Above a group's page and above founding one. */
export const GROUPS_CRUMBS: Crumb[] = [{ label: "Skupiny", to: ROUTES.groups }]

/** Above a page of the group (its new event); until the group loads, the list. */
export function groupPageCrumbs(group: Pick<GroupDetail, "id" | "name"> | undefined): Crumb[] {
  return group
    ? [
        ...GROUPS_CRUMBS,
        { label: group.name, to: ROUTES.groupDetail, params: { groupId: group.id } },
      ]
    : GROUPS_CRUMBS
}

/** Above the group's edit form, which its management opens. */
export function groupEditCrumbs(group: Pick<GroupDetail, "id" | "name"> | undefined): Crumb[] {
  return group
    ? [
        ...groupPageCrumbs(group),
        { label: "Správa skupiny", to: "/skupiny/$groupId/sprava", params: { groupId: group.id } },
      ]
    : GROUPS_CRUMBS
}
