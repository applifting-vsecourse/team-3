import { describe, expect, it } from "vitest"

import {
  canOrganizeFor,
  copiedPhotoType,
  eventCopyNote,
  eventCopySearchSchema,
  eventCopyValues,
} from "@/features/events/lib/eventCopy"
import { anEventDetail } from "@/features/events/test/anEvent"

const club = { id: "g1", name: "Běžci z Letné" }

describe("eventCopyValues", () => {
  it("copies what the event is, where, for how many and how people join", () => {
    const values = eventCopyValues(
      anEventDetail({ approvalMode: "approval", maxParticipants: null, emailOnJoin: true }),
      null,
    )

    expect(values).toEqual({
      title: "Language exchange: CZ/EN/ES",
      description: "Procvičte si angličtinu a španělštinu u kávy.\nZačátečníci vítáni.",
      activityId: "a-tandem",
      localityId: "l-praha-8",
      lat: 50.1,
      lng: 14.45,
      address: "Kavárna Pražírna, Dělnická 12, Praha 8",
      minParticipants: 4,
      maxParticipants: null,
      approvalMode: "approval",
      priceCzk: null,
      level: null,
      whatToBring: null,
      emailOnJoin: true,
    })
  })

  it("copies the price, the level and what to bring (QA-A104)", () => {
    const values = eventCopyValues(
      anEventDetail({ priceCzk: 120, level: "beginner", whatToBring: "Sálová obuv" }),
      null,
    )

    expect(values).toMatchObject({ priceCzk: 120, level: "beginner", whatToBring: "Sálová obuv" })
    expect(values).not.toHaveProperty("offAppCount")
  })

  it("never copies the term, the people or the group's choice on one's own event", () => {
    const values = eventCopyValues(
      anEventDetail({
        endsAt: new Date("2026-10-23T18:00:00.000Z"),
        group: club,
        visibility: "members",
      }),
      null,
    )

    expect(values).not.toHaveProperty("startsAt")
    expect(values).not.toHaveProperty("endsAt")
    expect(values).not.toHaveProperty("participants")
    expect(values).not.toHaveProperty("visibility")
    expect(values).not.toHaveProperty("groupId")
  })

  it("keeps who sees it on the same group's form", () => {
    const event = anEventDetail({ group: club, visibility: "members" })

    expect(eventCopyValues(event, "g1").visibility).toBe("members")
    expect(eventCopyValues(event, "g2")).not.toHaveProperty("visibility")
  })

  it("leaves the e-mail for each sign-up off for a fellow admin, who doesn't have it", () => {
    expect(eventCopyValues(anEventDetail({ emailOnJoin: null }), null)).not.toHaveProperty(
      "emailOnJoin",
    )
  })

  it("an event without a description starts the form empty there", () => {
    expect(eventCopyValues(anEventDetail({ description: null }), null).description).toBeNull()
  })
})

describe("canOrganizeFor", () => {
  const admin = { role: "admin", status: "active" } as const

  it("only an active admin of a running group", () => {
    expect(canOrganizeFor({ status: "active", viewerMembership: admin })).toBe(true)
    expect(canOrganizeFor({ status: "inactive", viewerMembership: admin })).toBe(false)
    expect(
      canOrganizeFor({ status: "active", viewerMembership: { role: "member", status: "active" } }),
    ).toBe(false)
    expect(
      canOrganizeFor({ status: "active", viewerMembership: { role: "admin", status: "blocked" } }),
    ).toBe(false)
    expect(canOrganizeFor({ status: "active", viewerMembership: null })).toBe(false)
  })
})

describe("eventCopyNote", () => {
  it("says whose copy it is and that the term is new", () => {
    expect(eventCopyNote({ title: "Běh Stromovkou", group: null }, null)).toBe(
      "Kopie akce „Běh Stromovkou“. Vyber nový termín.",
    )
  })

  // review #539: a members-only event of the group becomes public as one's own
  it("says a group's event became one's own, public event", () => {
    expect(eventCopyNote({ title: "Běh Stromovkou", group: club }, "notAdmin")).toBe(
      "Kopie akce „Běh Stromovkou“. Vyber nový termín. Skupinu Běžci z Letné už nespravuješ, kopie bude tvoje vlastní, veřejná akce.",
    )
  })

  it("tells a group that is no longer active apart", () => {
    expect(eventCopyNote({ title: "Běh Stromovkou", group: club }, "inactive")).toBe(
      "Kopie akce „Běh Stromovkou“. Vyber nový termín. Skupina Běžci z Letné už není aktivní, kopie bude tvoje vlastní, veřejná akce.",
    )
  })
})

describe("copiedPhotoType", () => {
  it("keeps the type the photo was served with", () => {
    expect(copiedPhotoType("image/png", "k1.webp")).toBe("image/png")
  })

  it("without one, takes it from the key's extension, else JPEG", () => {
    expect(copiedPhotoType("", "events/k1.WEBP")).toBe("image/webp")
    expect(copiedPhotoType("", "k1.png")).toBe("image/png")
    expect(copiedPhotoType("", "k1")).toBe("image/jpeg")
    expect(copiedPhotoType("", "k1.gif")).toBe("image/jpeg")
  })
})

describe("eventCopySearchSchema", () => {
  it("takes the event's id and ignores an empty or odd one", () => {
    expect(eventCopySearchSchema.parse({ z: "e1" })).toEqual({ z: "e1" })
    expect(eventCopySearchSchema.parse({ z: "" })).toEqual({ z: undefined })
    expect(eventCopySearchSchema.parse({ z: 42 })).toEqual({ z: undefined })
    expect(eventCopySearchSchema.parse({})).toEqual({})
  })
})
