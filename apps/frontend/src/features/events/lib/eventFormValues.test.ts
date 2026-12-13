import { describe, expect, it } from "vitest"

import { initialImageValue } from "@/components/ImageField/ImageField"

import type { EventFormValues } from "@/features/events/lib/eventFormSchema"
import {
  eventFormDefaults,
  eventInputOf,
  isNewsForParticipants,
  participantCountNote,
} from "@/features/events/lib/eventFormValues"

const NO_IMAGE = initialImageValue(null)

const filled: EventFormValues = {
  title: " Deskovky ",
  activityId: "a-deskove-hry",
  localityId: "l-praha-8",
  place: { lat: 50.1, lng: 14.4 },
  address: " Křižíkova 52 ",
  day: "2027-03-01",
  start: "18:00",
  end: "",
  minParticipants: "4",
  maxParticipants: "",
  offAppCount: "",
  approvalMode: "open",
  emailOnJoin: true,
  visibility: "members",
  description: "  ",
  image: NO_IMAGE,
  priceKind: "paid",
  price: "120",
  level: "none",
  whatToBring: "",
}

describe("eventFormDefaults", () => {
  it("an empty form for a new event", () => {
    const values = eventFormDefaults({ image: NO_IMAGE, isMembersOnlyAtStart: false })
    expect(values).toMatchObject({
      title: "",
      place: null,
      day: "",
      offAppCount: "",
      approvalMode: "open",
      visibility: "public",
      priceKind: "none",
      level: "none",
    })
  })

  it("the edited event in Prague time, with its price kind; a saved 0 off the app stays empty", () => {
    const values = eventFormDefaults({
      initialValues: {
        lat: 50.1,
        lng: 14.4,
        startsAt: "2027-03-01T17:00:00.000Z",
        endsAt: "2027-03-01T20:30:00.000Z",
        offAppCount: 0,
        priceCzk: 0,
      },
      image: NO_IMAGE,
      isMembersOnlyAtStart: false,
    })
    expect(values).toMatchObject({
      place: { lat: 50.1, lng: 14.4 },
      day: "2027-03-01",
      start: "18:00",
      end: "21:30",
      offAppCount: "",
      priceKind: "free",
      price: "",
    })
  })

  it("members-only at the start, unless the event says otherwise; a draft goes over all", () => {
    expect(eventFormDefaults({ image: NO_IMAGE, isMembersOnlyAtStart: true }).visibility).toBe(
      "members",
    )
    expect(
      eventFormDefaults({
        initialValues: { visibility: "public" },
        image: NO_IMAGE,
        isMembersOnlyAtStart: true,
      }).visibility,
    ).toBe("public")
    expect(
      eventFormDefaults({
        initialValues: { title: "Old" },
        draft: { title: "Typed" },
        image: NO_IMAGE,
        isMembersOnlyAtStart: false,
      }).title,
    ).toBe("Typed")
  })
})

describe("eventInputOf", () => {
  it("trims the text, sends empty as null and the start as a Prague instant", () => {
    const input = eventInputOf(filled, { canSetEmailOnJoin: true })
    expect(input).toMatchObject({
      title: "Deskovky",
      address: "Křižíkova 52",
      description: null,
      startsAt: "2027-03-01T17:00:00.000Z",
      endsAt: null,
      minParticipants: 4,
      maxParticipants: null,
      offAppCount: 0,
      priceCzk: 120,
      level: null,
      whatToBring: null,
      emailOnJoin: true,
    })
    expect(input).not.toHaveProperty("groupId")
    expect(input).not.toHaveProperty("visibility")
  })

  it("free is 0, not given is null", () => {
    expect(
      eventInputOf({ ...filled, priceKind: "free" }, { canSetEmailOnJoin: true }).priceCzk,
    ).toBe(0)
    expect(
      eventInputOf({ ...filled, priceKind: "none" }, { canSetEmailOnJoin: true }).priceCzk,
    ).toBeNull()
  })

  it("the e-mail per sign-up only for an open event, and only when the organizer edits", () => {
    expect(
      eventInputOf({ ...filled, approvalMode: "approval" }, { canSetEmailOnJoin: true })
        .emailOnJoin,
    ).toBe(false)
    expect(eventInputOf(filled, { canSetEmailOnJoin: false })).not.toHaveProperty("emailOnJoin")
  })

  it("a new group event sends the group and who sees it", () => {
    expect(eventInputOf(filled, { canSetEmailOnJoin: true, groupId: "g-1" })).toMatchObject({
      groupId: "g-1",
      visibility: "members",
    })
  })
})

describe("isNewsForParticipants", () => {
  it("a changed time, place or price, not the title", () => {
    expect(isNewsForParticipants({ title: true })).toBe(false)
    expect(isNewsForParticipants({ start: true })).toBe(true)
    // react-hook-form marks an object field by its keys
    expect(isNewsForParticipants({ place: { lat: true } })).toBe(true)
    expect(isNewsForParticipants({ localityId: true })).toBe(true)
  })
})

describe("participantCountNote", () => {
  it("the floor when editing with somebody in, otherwise what the numbers do", () => {
    expect(participantCountNote(true, 3, "", 0)).toBe(
      "Maximum nejde snížit pod počet přihlášených (3). Bez maxima se může přihlásit kdokoli.",
    )
    expect(participantCountNote(true, 0, "", 0)).toMatch(/^U akce se ukáže/)
    expect(participantCountNote(false, 3, "", 0)).toMatch(/^U akce se ukáže/)
  })

  it("the saved people off the app while the typed number isn't one", () => {
    expect(participantCountNote(true, 0, "x", 2)).toMatch(/\(2: 0 z aplikace a 2 mimo ni\)/)
  })
})
