import { describe, expect, it } from "vitest"

import type { ProfileInput } from "@/features/profile/api/profileSchemas"

import { collectDraft } from "./profileDraft"

const base: ProfileInput = {
  nickname: "Jana",
  bio: "",
  homeLocalityId: "praha",
  interestIds: ["beh", "volejbal"],
}

describe("collectDraft", () => {
  it("keeps only what was changed, so a newer choice in the wizard isn't overwritten", () => {
    expect(collectDraft(base, { ...base, bio: "Ahoj", interestIds: ["beh", "volejbal"] })).toEqual({
      settings: { bio: "Ahoj" },
      photo: undefined,
    })
  })

  it("keeps a changed list and the picked photo", () => {
    const photo = { type: "remove" } as never
    expect(collectDraft(base, { ...base, interestIds: ["beh"] }, photo)).toEqual({
      settings: { interestIds: ["beh"] },
      photo,
    })
  })
})
