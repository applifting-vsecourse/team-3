import { describe, expect, it } from "vitest"

import type { ProfileInput } from "@/features/profile/api/profileSchemas"

import { profileChanges, saveErrorOf } from "./profileSave"

const values: ProfileInput = {
  firstName: "Jana",
  lastName: "Nováková",
  nickname: "Jana N.",
  bio: "Běhám.",
  photoVisibility: "everyone",
  bioVisibility: "friends",
  pastEventsVisibility: "nobody",
  homeLocalityId: "brno",
  interestIds: ["running"],
}

const changedOnly =
  (...fields: (keyof ProfileInput)[]) =>
  (field: keyof ProfileInput) =>
    fields.includes(field)

describe("profileChanges", () => {
  it("leaves out the untouched name, bio and visibility on /profil/upravit", () => {
    expect(profileChanges(values, changedOnly(), false)).toEqual({
      nickname: "Jana N.",
      homeLocalityId: "brno",
      interestIds: ["running"],
    })
  })

  it("sends a changed surname without the untouched first name", () => {
    expect(profileChanges(values, changedOnly("lastName", "bio"), false)).toMatchObject({
      lastName: "Nováková",
      bio: "Běhám.",
    })
    expect(profileChanges(values, changedOnly("lastName"), false)).not.toHaveProperty("firstName")
  })

  it("always sends the bio and who sees what in the onboarding, never an untouched name", () => {
    const sent = profileChanges(values, changedOnly(), true)
    expect(sent).toMatchObject({
      bio: "Běhám.",
      photoVisibility: "everyone",
      bioVisibility: "friends",
      pastEventsVisibility: "nobody",
    })
    expect(sent).not.toHaveProperty("firstName")
    expect(sent).not.toHaveProperty("lastName")
  })
})

describe("saveErrorOf", () => {
  it("puts a field's refusal at its field", () => {
    expect(saveErrorOf("HOME_LOCALITY_CHANGE_LIMIT", "Zkus to zítra.")).toEqual({
      at: "field",
      field: "homeLocalityId",
      message: "Zkus to zítra.",
    })
  })

  it("puts a refused photo at the photo and at the button", () => {
    expect(saveErrorOf("INVALID_PHOTO", "Fotka je moc velká.")).toEqual({
      at: "photo",
      message: "Fotka je moc velká.",
      buttonMessage: "Profil se neuložil, fotku nejde použít. Fotka je moc velká.",
    })
  })

  it("says anything else at the button", () => {
    expect(saveErrorOf(undefined, "Server neodpověděl.")).toEqual({
      at: "button",
      message: "Server neodpověděl.",
    })
  })
})
