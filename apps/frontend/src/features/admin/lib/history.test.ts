import { describe, expect, it } from "vitest"

import type { HistoryItem } from "@/features/admin/api/historyApi"
import {
  historyMetaLine,
  historyParams,
  historyStatus,
  reportCountCell,
  revertConsequence,
  targetLink,
} from "@/features/admin/lib/history"

const item: HistoryItem = {
  id: "a1",
  type: "block_user",
  targetType: "user",
  targetId: "u1",
  target: { label: "Karel Svoboda", eventId: null },
  reason: "Výhrůžky.",
  reasonKind: "dangerous",
  reportCount: 2,
  at: new Date("2026-11-28T08:14:00.000Z"),
  by: { id: "admin", name: "Hana Kovářová" },
  revertedAt: null,
  revertedBy: null,
  canRevert: true,
}

describe("historyParams (#71)", () => {
  it("everything from the first page without anything in the URL", () => {
    expect(historyParams({ stav: "historie" })).toEqual({
      filter: "all",
      period: "all",
      q: "",
      page: 1,
    })
  })

  it("the URL's Czech values become the API's", () => {
    expect(
      historyParams({ stav: "historie", filtr: "vracene", obdobi: "30-dni", q: "spam", strana: 2 }),
    ).toEqual({ filter: "reverted", period: "30d", q: "spam", page: 2 })
  })
})

describe("a row (Figma S-01hd, S-01h)", () => {
  it("holds, or was reverted when", () => {
    expect(historyStatus(item)).toEqual({ label: "Platí", tone: "outline" })
    expect(historyStatus({ revertedAt: new Date("2026-11-20T17:06:00.000Z") })).toEqual({
      label: "Vráceno 20. 11. 18:06",
      tone: "quiet",
    })
  })

  it("the count, „–“ without reports", () => {
    expect(reportCountCell(2)).toBe("2")
    expect(reportCountCell(0)).toBe("–")
  })

  it("a card's last line", () => {
    expect(historyMetaLine(item)).toBe("28. 11. 9:14 · Hana Kovářová · 2 nahlášení")
    expect(historyMetaLine({ ...item, reportCount: 0 })).toBe(
      "28. 11. 9:14 · Hana Kovářová · bez nahlášení",
    )
  })

  it("the target's link: the profile, the event, a rating's event, nothing when gone", () => {
    expect(targetLink(item)).toEqual({ to: "/uzivatele/$userId", params: { userId: "u1" } })
    expect(
      targetLink({
        targetType: "rating",
        targetId: "r1",
        target: { label: "Anonym 42 · k akci Lezení", eventId: "e9" },
      }),
    ).toEqual({ to: "/akce/$eventId", params: { eventId: "e9" } })
    expect(targetLink({ ...item, target: { label: null, eventId: null } })).toBeNull()
  })
})

describe("revertConsequence (#71)", () => {
  it("says what comes back", () => {
    expect(revertConsequence(item)).toBe(
      "Karel Svoboda se zase přihlásí a profil uvidí ostatní. Akce, které blokace jen deaktivovala, se znovu zveřejní; zrušené zůstanou zrušené.",
    )
    expect(
      revertConsequence({ type: "hide_event", target: { label: "Deskovky", eventId: "e1" } }),
    ).toBe("Akce Deskovky bude zase veřejná ve výpisu, na mapě i na úvodní stránce.")
  })
})
