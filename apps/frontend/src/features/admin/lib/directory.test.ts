import { describe, expect, it } from "vitest"

import type { DirectoryEvent, DirectoryUser } from "@/features/admin/api/directoryApi"
import {
  answeredLine,
  chipOf,
  countLabel,
  directorySearchSchema,
  EVENT_CHIPS,
  eventAttention,
  eventDateLabel,
  eventOccupancy,
  reportsLabel,
  userActivity,
  userAttention,
  userStatus,
} from "@/features/admin/lib/directory"

const event: DirectoryEvent = {
  id: "e1",
  title: "Zaručený výdělek – běh pro investory",
  activity: "Běh",
  startsAt: new Date("2026-12-06T08:00:00.000Z"),
  locality: "Praha 7",
  approvedCount: 3,
  maxParticipants: 20,
  status: "published",
  cancelledAt: null,
  organizer: { id: "u1", name: "Marek Dvořák" },
  group: null,
  openReports: null,
  hidden: null,
}

const user: DirectoryUser = {
  id: "u1",
  name: "Marek Dvořák",
  nickname: "Marek D.",
  email: "marek@example.cz",
  createdAt: new Date("2026-10-12T10:00:00.000Z"),
  organizedEvents: 3,
  adminGroups: 1,
  attention: null,
  blocked: null,
}

describe("directorySearchSchema (#353)", () => {
  it("opens on events and drops what it doesn't know", () => {
    expect(directorySearchSchema.parse({})).toEqual({ typ: "akce" })
    expect(directorySearchSchema.parse({ typ: "nic", strana: "0" })).toEqual({ typ: "akce" })
    expect(directorySearchSchema.parse({ typ: "lide", strana: "2", id: "u1" })).toEqual({
      typ: "lide",
      strana: 2,
      id: "u1",
    })
  })
})

describe("chipOf", () => {
  it("takes the URL's chip when the list has it, else the first", () => {
    expect(chipOf(EVENT_CHIPS, "deaktivovane").filter).toBe("hidden")
    expect(chipOf(EVENT_CHIPS, "zablokovani").filter).toBe("all")
    expect(chipOf(EVENT_CHIPS, undefined).value).toBe("vse")
  })
})

describe("labels of a row (#353, Figma S-02)", () => {
  it("says the date as „ne 6. 12. 9:00“ in Prague time", () => {
    expect(eventDateLabel(event.startsAt)).toBe("ne 6. 12. 9:00")
  })

  it("counts the reports with the most frequent reason", () => {
    expect(
      reportsLabel({
        count: 3,
        reasons: [
          { reason: "spam", count: 2 },
          { reason: "other", count: 1 },
        ],
      }),
    ).toBe("3 nahlášení: spam 2×")
    expect(reportsLabel({ count: 1, reasons: [{ reason: "dangerous", count: 1 }] })).toBe(
      "1 nahlášení: nebezpečné",
    )
  })

  it("puts reports before what happened to the event", () => {
    expect(eventAttention(event)).toBeNull()
    expect(
      eventAttention({
        ...event,
        status: "hidden",
        hidden: { at: new Date("2026-11-26T09:02:00.000Z"), by: { id: "a", name: "Ondřej Vlk" } },
      }),
    ).toBe("Deaktivace 26. 11. · Ondřej Vlk")
    expect(
      eventAttention({
        ...event,
        status: "hidden",
        openReports: { count: 1, reasons: [{ reason: "spam", count: 1 }] },
      }),
    ).toBe("1 nahlášení: spam")
    expect(
      eventAttention({
        ...event,
        status: "cancelled",
        cancelledAt: new Date("2026-12-06T09:00:00.000Z"),
      }),
    ).toBe("Zrušeno organizátorem")
  })

  it("says the occupancy as everywhere else", () => {
    expect(eventOccupancy(event)).toBe("3 z 20")
    expect(eventOccupancy({ approvedCount: 5, maxParticipants: null })).toBe("5 lidí")
  })

  it("counts a user's reports on how many targets, and a block", () => {
    expect(userAttention({ ...user, attention: { reports: 4, targets: 3 } })).toBe(
      "4 nahlášení na 3 cíle",
    )
    expect(userAttention({ ...user, attention: { reports: 7, targets: 5 } })).toBe(
      "7 nahlášení na 5 cílů",
    )
    expect(userAttention({ ...user, attention: { reports: 2, targets: 1 } })).toBe("2 nahlášení")
    expect(
      userAttention({ ...user, blocked: { at: new Date("2026-11-28T08:00:00Z"), by: null } }),
    ).toBe("Blokace 28. 11.")
  })

  it("says a user's activity with Czech plurals", () => {
    expect(userActivity(user)).toBe("3 akce · spravuje 1 skupinu")
    expect(userActivity({ organizedEvents: 0, adminGroups: 0 })).toBe("0 akcí")
    expect(countLabel(5, ["akce", "akce", "akcí"])).toBe("5 akcí")
  })

  it("never says „Zablokovaný“: the state, not a gendered word", () => {
    expect(userStatus({ blocked: { at: new Date(), by: null } }).label).toBe("Zablokováno")
    expect(userStatus({ blocked: null }).label).toBe("Aktivní")
  })
})

describe("answeredLine (#71, Figma S-02ud)", () => {
  const run = (type: "event" | "group", openReports: number) => ({
    type,
    id: `${type}-${openReports}`,
    title: "x",
    status: type === "event" ? ("published" as const) : ("active" as const),
    startsAt: null,
    members: null,
    openReports,
  })
  const quote = { reason: "spam", comment: null, createdAt: new Date(), reporter: null }

  it("says what is reported and that a block resolves all of it", () => {
    expect(
      answeredLine({
        attention: { reports: 4, targets: 2 },
        runs: [run("event", 3), run("group", 1)],
        reports: [],
      }),
    ).toBe(
      "Nahlášení míří na akci a skupinu, které pořádá – rozhodneš u nich, nebo blokací vyřídíš všechna 4.",
    )
  })

  it("counts the profile in the total and names ratings the user wrote", () => {
    expect(
      answeredLine({
        attention: { reports: 4, targets: 3 },
        runs: [run("event", 1), run("event", 1)],
        reports: [quote] as never,
      }),
    ).toBe(
      "Nahlášení míří na 2 akce, které pořádá, a na hodnocení, která napsal(a) – rozhodneš u nich, nebo blokací vyřídíš všechna 4.",
    )
  })

  it("nothing but the profile: no sentence", () => {
    expect(
      answeredLine({ attention: { reports: 1, targets: 1 }, runs: [], reports: [quote] as never }),
    ).toBeNull()
    expect(answeredLine({ attention: null, runs: [run("event", 0)], reports: [] })).toBeNull()
  })
})
