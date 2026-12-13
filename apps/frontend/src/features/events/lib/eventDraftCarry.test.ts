import { afterEach, describe, expect, it } from "vitest"

import type { EventFormValues } from "@/features/events/components/form/EventForm"

import {
  carryEventDraft,
  clearEventDraft,
  fitCarriedDraft,
  isDraftEmpty,
  peekEventDraft,
  peekEventDraftCopyId,
} from "./eventDraftCarry"

const empty: EventFormValues = {
  title: "",
  activityId: "",
  localityId: "",
  place: null,
  address: "",
  day: "",
  start: "",
  end: "",
  minParticipants: "",
  maxParticipants: "",
  offAppCount: "",
  approvalMode: "open",
  emailOnJoin: false,
  visibility: "public",
  priceKind: "none",
  price: "",
  level: "none",
  whatToBring: "",
  description: "",
  image: { kind: "none" },
}

const typed: EventFormValues = {
  ...empty,
  title: "Florbal na Letné",
  activityId: "a-florbal",
  localityId: "l-praha-7",
  place: { lat: 50.1, lng: 14.43 },
  address: "Sportovní hala, Praha 7",
  day: "2026-12-05",
  start: "18:00",
  end: "20:00",
  minParticipants: "6",
  maxParticipants: "12",
  approvalMode: "approval",
  description: "Hrajeme pro radost.",
}

const group = { activityId: "a-volejbal", localityId: "l-brno" }

afterEach(() => clearEventDraft())

describe("carrying a draft over „Pořádá“ (QA-11)", () => {
  it("hands the draft only to the form it was carried to, until cleared", () => {
    carryEventDraft("g1", typed)

    expect(peekEventDraft(null)).toBeUndefined()
    expect(peekEventDraft("g1")).toBe(typed)
    // StrictMode reads twice
    expect(peekEventDraft("g1")).toBe(typed)
    clearEventDraft()
    expect(peekEventDraft("g1")).toBeUndefined()
  })

  // #521 × #534: the copy's photo is only a preview in the draft, the next form downloads it
  it("carries the event a copy was made of along with the draft", () => {
    carryEventDraft("g1", typed, "e1")

    expect(peekEventDraftCopyId(null)).toBeUndefined()
    expect(peekEventDraftCopyId("g1")).toBe("e1")
    carryEventDraft(null, typed)
    expect(peekEventDraftCopyId(null)).toBeUndefined()
  })

  it("counts only what was typed, not the starting choices", () => {
    expect(isDraftEmpty({ ...empty, activityId: "a-x", localityId: "l-y" })).toBe(true)
    expect(isDraftEmpty({ ...empty, minParticipants: "3" })).toBe(false)
    expect(isDraftEmpty({ ...empty, place: { lat: 1, lng: 2 } })).toBe(false)
    const file = new File(["x"], "plakat.png", { type: "image/png" })
    expect(isDraftEmpty({ ...empty, image: { kind: "file", file } })).toBe(false)
  })

  it("to a group: keeps the time, place, numbers, text and photo; the activity becomes the group's", () => {
    const { draft, note } = fitCarriedDraft(typed, group)

    expect(draft).toMatchObject({
      title: "Florbal na Letné",
      place: { lat: 50.1, lng: 14.43 },
      address: "Sportovní hala, Praha 7",
      day: "2026-12-05",
      start: "18:00",
      end: "20:00",
      minParticipants: "6",
      maxParticipants: "12",
      approvalMode: "approval",
      description: "Hrajeme pro radost.",
      // the place picked stays with its locality
      localityId: "l-praha-7",
    })
    expect(draft).not.toHaveProperty("activityId")
    expect(draft).not.toHaveProperty("visibility")
    expect(note).toBe("Vyplněné údaje zůstaly. Aktivita je teď podle skupiny.")
  })

  it("to a group without a picked locality: the group's", () => {
    expect(fitCarriedDraft({ ...typed, localityId: "" }, group).draft.localityId).toBe("l-brno")
  })

  // review #521: group A → group B without a place kept group A's locality
  it("to a group with no place set: the group's locality, not the previous group's", () => {
    const fromGroupA = { ...typed, address: "", place: null, localityId: "l-praha-7" }
    expect(fitCarriedDraft(fromGroupA as EventFormValues, group).draft.localityId).toBe("l-brno")
  })

  it("to another group: who sees it is picked anew", () => {
    const { draft, note } = fitCarriedDraft(
      { ...typed, activityId: group.activityId, visibility: "members" },
      group,
    )

    expect(draft).not.toHaveProperty("visibility")
    expect(note).toBe("Vyplněné údaje zůstaly. Kdo akci uvidí, vyber znovu.")
  })

  it("to one's own event: keeps the group's activity, and says it is public", () => {
    const { draft, note } = fitCarriedDraft({ ...typed, visibility: "members" }, null)

    expect(draft).toMatchObject({ activityId: "a-florbal", localityId: "l-praha-7" })
    expect(note).toBe("Vyplněné údaje zůstaly. Akce bez skupiny je veřejná.")
  })

  it("nothing typed: no note, and an empty locality doesn't clear the page's own", () => {
    const { draft, note } = fitCarriedDraft(empty, null)

    expect(note).toBeNull()
    expect(draft).not.toHaveProperty("localityId")
    expect(draft).not.toHaveProperty("activityId")
  })

  // review #521: nothing typed, so nothing „zůstalo“ – only what changed is said
  it("nothing typed but something changed: the note says only the change", () => {
    expect(fitCarriedDraft({ ...empty, activityId: "a-florbal" }, group).note).toBe(
      "Aktivita je teď podle skupiny.",
    )
    expect(fitCarriedDraft({ ...empty, visibility: "members" }, null).note).toBe(
      "Akce bez skupiny je veřejná.",
    )
  })
})
