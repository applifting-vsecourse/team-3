import { describe, expect, it } from "vitest"

import {
  announcementRecipientsLabel,
  formatAnnouncementTime,
  groupCountLabel,
  groupFacts,
  groupTypeHint,
  memberCountLabel,
  myGroupTypeLabel,
  remainingAnnouncementsLabel,
  showGroupsLabel,
} from "./formatGroup"

describe("memberCountLabel", () => {
  it.each([
    [0, "0 členů"],
    [1, "1 člen"],
    [2, "2 členové"],
    [4, "4 členové"],
    [5, "5 členů"],
    [22, "22 členů"],
  ])("%i → %s", (count, label) => {
    expect(memberCountLabel(count)).toBe(label)
  })
})

describe("groupCountLabel", () => {
  it.each([
    [0, "0 skupin"],
    [1, "1 skupina"],
    [3, "3 skupiny"],
    [9, "9 skupin"],
  ])("%i → %s", (count, label) => {
    expect(groupCountLabel(count)).toBe(label)
  })
})

describe("showGroupsLabel", () => {
  it("waits for the count, then declines it", () => {
    expect(showGroupsLabel(undefined)).toBe("Zobrazit skupiny")
    expect(showGroupsLabel(1)).toBe("Zobrazit 1 skupinu")
    expect(showGroupsLabel(2)).toBe("Zobrazit 2 skupiny")
    expect(showGroupsLabel(0)).toBe("Zobrazit 0 skupin")
  })
})

describe("groupFacts", () => {
  it("activity · locality · members, as on the card", () => {
    expect(
      groupFacts({
        activity: { name: "Florbal" },
        locality: { name: "Praha 9" },
        memberCount: 8,
      }),
    ).toBe("Florbal · Praha 9 · 8 členů")
  })
})

describe("myGroupTypeLabel", () => {
  it("says that my request waits, else just the type (the role is the section)", () => {
    expect(myGroupTypeLabel({ type: "closed", membership: { status: "pending" } })).toBe(
      "Neveřejná – žádost čeká na schválení",
    )
    expect(myGroupTypeLabel({ type: "public", membership: { status: "active" } })).toBe(
      "Veřejná – přidáš se rovnou",
    )
  })
})

describe("announcements (#194)", () => {
  it("the time is Prague time: 23:30 UTC in winter is already the next day", () => {
    expect(formatAnnouncementTime(new Date("2026-10-22T18:10:00.000Z"))).toBe("čt 22. 10. v 20:10")
    expect(formatAnnouncementTime(new Date("2026-11-07T23:30:00.000Z"))).toBe("ne 8. 11. v 0:30")
  })

  it.each([
    // only the admin: nobody else to write to
    [
      1,
      "Ve skupině zatím nikdo další není. E-mail přijde jen tobě a oznámení zůstane na stránce skupiny pro nové členy.",
    ],
    [
      2,
      "Oznámení přijde e-mailem všem 2 aktivním členům a uvidí ho na stránce skupiny. Čekající žadatelé ho nedostanou.",
    ],
    [
      5,
      "Oznámení přijde e-mailem všem 5 aktivním členům a uvidí ho na stránce skupiny. Čekající žadatelé ho nedostanou.",
    ],
  ])("%i active members, the admin included: %s", (count, label) => {
    expect(announcementRecipientsLabel(count)).toBe(label)
  })

  it("says what is left of today's limit, and when nothing is", () => {
    expect(remainingAnnouncementsLabel(3)).toBe("Dnes můžeš skupině poslat ještě 3 oznámení.")
    expect(remainingAnnouncementsLabel(1)).toBe("Dnes můžeš skupině poslat ještě 1 oznámení.")
    expect(remainingAnnouncementsLabel(0)).toBe(
      "Dnes už skupině další oznámení poslat nemůžeš. Zkus to zítra.",
    )
  })
})

describe("groupTypeHint", () => {
  it.each([
    [{ type: "public" }, false, "Veřejná skupina", "Kdokoli se přidá jedním klepnutím."],
    [{ type: "closed" }, false, "Neveřejná skupina", "Správce schvaluje žádosti o členství."],
    [{ type: "closed" }, true, "Neveřejná skupina", "Žádosti schvaluješ ty."],
    [
      { type: "public", recruitingPaused: true },
      false,
      "Veřejná skupina",
      "Teď nenabírá nové členy.",
    ],
  ] as const)("%o, admin %s: %s – %s", (group, isAdmin, name, description) => {
    expect(groupTypeHint(group, isAdmin)).toEqual({ name, description })
  })
})
