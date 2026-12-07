import { describe, expect, it } from "vitest"

import type { QueueTarget } from "@/features/admin/api/reportQueueApi"
import {
  bandLine,
  earlierLabel,
  queueParams,
  reasonsLabel,
  reportersLabel,
  reportQueueSearchSchema,
  waitLabel,
} from "@/features/admin/lib/reportQueue"

const now = new Date("2026-12-06T12:00:00.000Z")
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000)

const report = (id: string, name: string): QueueTarget["reports"][number] => ({
  id: `r-${id}`,
  reason: "spam",
  note: null,
  createdAt: now,
  reporter: { id, name },
  reported: null,
})

describe("the queue's address (#71)", () => {
  it("is the open ones of every type, the oldest first, until the URL says otherwise", () => {
    expect(queueParams(reportQueueSearchSchema.parse({}))).toEqual({
      status: "open",
      type: "all",
      sort: "oldest",
      page: 1,
    })
    expect(
      queueParams(
        reportQueueSearchSchema.parse({
          stav: "zamitnuta",
          typ: "hodnoceni",
          razeni: "nejvic",
          strana: "2",
        }),
      ),
    ).toEqual({ status: "rejected", type: "rating", sort: "most", page: 2 })
  })

  it("an unknown chip in a shared link falls back to the first", () => {
    expect(queueParams(reportQueueSearchSchema.parse({ stav: "smazana", typ: "x" }))).toMatchObject(
      { status: "open", type: "all" },
    )
  })
})

describe("how a row reads (Figma S-01d)", () => {
  it("counts the reasons", () => {
    expect(
      reasonsLabel([
        { reason: "spam", count: 2 },
        { reason: "other", count: 1 },
      ]),
    ).toBe("Spam nebo podvod 2× · Něco jiného")
  })

  it("names the reporters short, each once, three at most", () => {
    expect(
      reportersLabel([
        report("a", "Pavla Veselá"),
        report("b", "Jiří Kolář"),
        report("a", "Pavla Veselá"),
        report("c", "Hana"),
      ]),
    ).toBe("Pavla V., Jiří K., Hana")
    expect(
      reportersLabel(["a", "b", "c", "d", "e"].map((id) => report(id, `Jana ${id.toUpperCase()}`))),
    ).toBe("Jana A., Jana B., Jana C. a 2 další")
  })

  it("says how long it waits in hours, then days", () => {
    expect(waitLabel(hoursAgo(0.2), now)).toBe("1 h")
    expect(waitLabel(hoursAgo(5), now)).toBe("5 h")
    expect(waitLabel(hoursAgo(30), now)).toBe("1 den")
    expect(waitLabel(hoursAgo(50), now)).toBe("2 dny")
    expect(waitLabel(hoursAgo(24 * 5), now)).toBe("5 dní")
  })

  it("the band counts the open ones of every type", () => {
    expect(bandLine({ reports: 9, targets: 6, oldestAt: hoursAgo(24 * 4) }, now)).toBe(
      "9 otevřených nahlášení na 6 cílech · nejstarší čeká 4 dny",
    )
    expect(bandLine({ reports: 1, targets: 1, oldestAt: hoursAgo(3) }, now)).toBe(
      "1 otevřené nahlášení na 1 cíli · nejstarší čeká 3 h",
    )
    expect(bandLine({ reports: 0, targets: 0, oldestAt: null }, now)).toMatch(/^Nic nečeká/)
  })

  it("says the last intervention: on the target, or a block of its organizer", () => {
    expect(earlierLabel({ earlier: null, responsible: null })).toBe("Dřív: žádný zásah")
    expect(
      earlierLabel({
        earlier: {
          type: "block_user",
          at: new Date("2026-12-03T10:00:00.000Z"),
          revertedAt: now,
          isOnPerson: true,
        },
        responsible: { id: "o", name: "Marek", isGone: false, role: "organizer", isAdmin: false },
      }),
    ).toBe("Dřív: blokace organizátora 3. 12. (vráceno)")
    expect(
      earlierLabel({
        earlier: {
          type: "hide_event",
          at: new Date("2026-12-03T10:00:00.000Z"),
          revertedAt: null,
          isOnPerson: false,
        },
        responsible: null,
      }),
    ).toBe("Dřív: deaktivace akce 3. 12.")
  })
})
