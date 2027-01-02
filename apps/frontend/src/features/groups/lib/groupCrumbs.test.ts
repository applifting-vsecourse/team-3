import { describe, expect, it } from "vitest"

import { groupEditCrumbs, groupPageCrumbs, GROUPS_CRUMBS } from "@/features/groups/lib/groupCrumbs"

const group = { id: "g1", name: "Běžci ze Stromovky" }
const labels = (crumbs: { label: string }[]) => crumbs.map((crumb) => crumb.label)

describe("groupCrumbs", () => {
  it("a page of the group leads to the group, its edit form to the management", () => {
    expect(labels(groupPageCrumbs(group))).toEqual(["Skupiny", "Běžci ze Stromovky"])
    expect(groupPageCrumbs(group)[1]).toMatchObject({ params: { groupId: "g1" } })
    expect(labels(groupEditCrumbs(group))).toEqual([
      "Skupiny",
      "Běžci ze Stromovky",
      "Správa skupiny",
    ])
  })

  it("only the list until the group loads", () => {
    expect(groupPageCrumbs(undefined)).toBe(GROUPS_CRUMBS)
    expect(groupEditCrumbs(undefined)).toBe(GROUPS_CRUMBS)
  })
})
