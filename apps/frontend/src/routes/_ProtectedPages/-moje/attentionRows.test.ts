import { describe, expect, it } from "vitest"

import { aMyEvent } from "@/features/events/test/anEvent"
import type { MyGroup } from "@/features/groups/api/groupSchemas"

import { attentionRows, canUsePromotionTip } from "./attentionRows"

// anEvent starts Fri 23. 10. 2026 at 17:30 Prague time; this is Thu 22. 10. at 10:00
const now = new Date("2026-10-22T08:00:00.000Z")
const hours = (count: number) => new Date(now.getTime() + count * 60 * 60 * 1000)

const organized = (overrides: Parameters<typeof aMyEvent>[0]) =>
  aMyEvent({ myParticipation: null, pendingRequests: 0, ...overrides })

/** Below its minimum: 2 of min. 4 */
const short = { approvedCount: 2, missingToMin: 2 }

const aGroup = (
  id: string,
  membership: MyGroup["membership"],
  pendingRequests: number | null,
): MyGroup => ({
  id,
  name: `Skupina ${id}`,
  type: "public",
  activity: {
    id: "a",
    slug: "volejbal",
    name: "Volejbal",
    category: { id: "c", slug: "c", name: "Týmové sporty", icon: "ball" },
  },
  locality: { id: "l", slug: "praha-7", name: "Praha 7" },
  memberCount: 6,
  membership,
  pendingRequests,
})
const admin = { role: "admin", status: "active" } as const

describe("attentionRows (PO-12, #536)", () => {
  it("is empty when nothing needs the organizer — no block at all", () => {
    expect(attentionRows([organized({})], [aGroup("g1", admin, 0)], now)).toEqual([])
  })

  it("an event with requests to decide → its detail at the requests (#557)", () => {
    expect(
      attentionRows([organized({ id: "e1", title: "Deskovky", pendingRequests: 2 })], [], now),
    ).toEqual([
      {
        kind: "event",
        id: "e1",
        title: "Deskovky",
        reason: "2 žádosti čekají",
        anchor: "zadosti",
      },
    ])
  })

  it("an event within 48 h below its minimum → its detail", () => {
    expect(attentionRows([organized({ id: "e2", title: "Běh", ...short })], [], now)).toEqual([
      {
        kind: "event",
        id: "e2",
        title: "Běh",
        reason: "zítra v 17:30, do minima chybí 2",
        anchor: undefined,
      },
    ])
  })

  // #556: the API's missingToMin (missingToMinimum) counts the people outside the app too
  it("people outside the app count to the minimum", () => {
    const filled = organized({ approvedCount: 2, offAppCount: 2, missingToMin: 0 })
    expect(attentionRows([filled], [], now)).toEqual([])

    const still = organized({ title: "Běh", approvedCount: 2, offAppCount: 1, missingToMin: 1 })
    expect(attentionRows([still], [], now)).toMatchObject([
      { reason: "zítra v 17:30, do minima chybí 1" },
    ])
  })

  it("48 h is the edge: later, or already started, it isn't urgent for the minimum", () => {
    const at = (startsAt: Date) => attentionRows([organized({ startsAt, ...short })], [], now)
    expect(at(hours(48))).toHaveLength(1)
    expect(at(new Date(hours(48).getTime() + 60 * 1000))).toEqual([])
    expect(at(hours(49))).toEqual([])
    expect(at(now)).toEqual([])
    expect(at(hours(-1))).toEqual([])
  })

  it("one row per event with both reasons", () => {
    const rows = attentionRows(
      [organized({ title: "Deskovky", pendingRequests: 2, ...short })],
      [],
      now,
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      reason: "2 žádosti čekají · zítra v 17:30, do minima chybí 2",
      // the requests come first: they are what the organizer decides
      anchor: "zadosti",
    })
  })

  it("leaves out cancelled events, full ones and those with the minimum reached", () => {
    expect(
      attentionRows(
        [
          organized({ status: "cancelled", pendingRequests: 3, ...short }),
          organized({ approvedCount: 4, missingToMin: 0 }),
        ],
        [],
        now,
      ),
    ).toEqual([])
  })

  it("no requests once an event runs: the API refuses deciding them then", () => {
    const running = organized({ startsAt: hours(-1), pendingRequests: 2 })
    expect(attentionRows([running], [], now)).toEqual([])
  })

  it("groups I run with requests to join come after the events, → the group's management", () => {
    const rows = attentionRows(
      [organized({ id: "e1", title: "Deskovky", pendingRequests: 1 })],
      [
        aGroup("g1", admin, 1),
        aGroup("g2", admin, 3),
        aGroup("g3", admin, 0),
        // a member sees no requests (the API sends null), nor does someone still asking
        aGroup("g4", { role: "member", status: "active" }, null),
        aGroup("g5", { role: "member", status: "pending" }, null),
      ],
      now,
    )
    expect(rows).toEqual([
      {
        kind: "event",
        id: "e1",
        title: "Deskovky",
        reason: "1 žádost čeká",
        anchor: "zadosti",
      },
      { kind: "group", id: "g1", title: "Skupina g1", reason: "1 žádost o členství čeká" },
      { kind: "group", id: "g2", title: "Skupina g2", reason: "3 žádosti o členství čekají" },
    ])
  })
})

describe("canUsePromotionTip", () => {
  const hasTip = (overrides: Parameters<typeof aMyEvent>[0], viewerId = "u1") =>
    canUsePromotionTip([organized({ ...short, ...overrides })], viewerId, { now, isEnabled: true })

  it("for the organizer of an event ahead that is short of people", () => {
    expect(hasTip({})).toBe(true)
    // however far away it is: promoting takes days to help
    expect(hasTip({ startsAt: hours(240) })).toBe(true)
  })

  it.each([
    ["has its people", { approvedCount: 4, missingToMin: 0 }],
    ["has begun", { startsAt: hours(-1) }],
    ["is cancelled", { status: "cancelled" as const }],
    ["is members only", { membersOnly: true }],
    ["is only through its link", { isPrivate: true }],
    ["is promoted already", { recommendedUntil: hours(12) }],
  ])("not when the event %s", (_, overrides) => {
    expect(hasTip(overrides)).toBe(false)
  })

  it("only events still short after approvals justify the tip", () => {
    expect(hasTip({ pendingRequests: 1 })).toBe(true)
    expect(hasTip({ pendingRequests: 2 })).toBe(false)
    expect(hasTip({ pendingRequests: 3 })).toBe(false)
    const covered = organized({ ...short, pendingRequests: 3 })
    const other = organized({ ...short, id: "another" })
    expect(canUsePromotionTip([covered, other], "u1", { now, isEnabled: true })).toBe(true)
  })

  it("not for a group's other admin, nor with the paid plan off", () => {
    expect(hasTip({}, "another-admin")).toBe(false)
    expect(canUsePromotionTip([organized(short)], "u1", { now, isEnabled: false })).toBe(false)
  })
})
