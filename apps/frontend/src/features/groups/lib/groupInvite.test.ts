import { describe, expect, it } from "vitest"

import {
  bySoonestExpiry,
  DEFAULT_LINK_FORM,
  groupInvitePath,
  inviteExpiryLine,
  inviteUseLine,
  inviteValidUntil,
  isInviteInvalidAtOnce,
  maxUsesSentence,
  parseLinkForm,
} from "@/features/groups/lib/groupInvite"

describe("group invite (#352)", () => {
  it("builds the invite's page", () => {
    expect(groupInvitePath("q3Zr1hXkE0bLw9yT2vNcAa")).toBe(
      "/pozvanka-do-skupiny/q3Zr1hXkE0bLw9yT2vNcAa",
    )
  })

  it("says until when it is valid, in Prague time", () => {
    expect(inviteValidUntil(new Date("2026-12-19T12:00:00.000Z"))).toBe("Platí do 19. 12.")
    // 23:30 UTC is already the next day in Prague
    expect(inviteValidUntil(new Date("2026-12-19T23:30:00.000Z"))).toBe("Platí do 20. 12.")
  })

  describe("inviteExpiryLine", () => {
    const now = new Date("2026-12-05T12:00:00.000Z")
    const after = (minutes: number) => new Date(now.getTime() + minutes * 60_000)

    it("a day or more left: the date and time, in Prague time", () => {
      expect(inviteExpiryLine(new Date("2026-12-12T17:00:00.000Z"), now)).toBe(
        "Platí do 12. 12. v 18:00",
      )
      expect(inviteExpiryLine(after(24 * 60), now)).toBe("Platí do 6. 12. v 13:00")
    })

    it("less than a day: a countdown in hours and minutes", () => {
      expect(inviteExpiryLine(after(23 * 60 + 59), now)).toBe("Vyprší za 23 h 59 min")
      expect(inviteExpiryLine(after(3 * 60 + 10), now)).toBe("Vyprší za 3 h 10 min")
      expect(inviteExpiryLine(after(2 * 60), now)).toBe("Vyprší za 2 h")
      expect(inviteExpiryLine(after(25), now)).toBe("Vyprší za 25 min")
      expect(inviteExpiryLine(new Date(now.getTime() + 30_000), now)).toBe("Vyprší za chvíli")
    })
  })

  it("lists the soonest to expire first", () => {
    const at = (iso: string) => ({ expiresAt: new Date(iso) })
    expect(
      bySoonestExpiry([at("2026-12-12T00:00:00Z"), at("2026-12-06T00:00:00Z")]).map((link) =>
        link.expiresAt.toISOString(),
      ),
    ).toEqual(["2026-12-06T00:00:00.000Z", "2026-12-12T00:00:00.000Z"])
  })

  it("agrees the verb and the noun with the limit", () => {
    expect(maxUsesSentence(1)).toBe("přidá se přes něj nejvýš 1 člověk")
    expect(maxUsesSentence(2)).toBe("přidají se přes něj nejvýš 2 lidé")
    expect(maxUsesSentence(4)).toBe("přidají se přes něj nejvýš 4 lidé")
    expect(maxUsesSentence(5)).toBe("přidá se přes něj nejvýš 5 lidí")
  })

  it("counts the places without anyone's gender", () => {
    expect(inviteUseLine(0, 1)).toBe("Využito 0 z 1 místa")
    expect(inviteUseLine(3, 10)).toBe("Využito 3 z 10 míst")
  })

  describe("parseLinkForm", () => {
    it("the defaults: a week, ten people", () => {
      expect(parseLinkForm(DEFAULT_LINK_FORM)).toEqual({
        ok: true,
        options: { validHours: 168, maxUses: 10 },
      })
    })

    it("hours stay hours, days become hours", () => {
      expect(parseLinkForm({ amount: " 3 ", unit: "hours", uses: "1" })).toEqual({
        ok: true,
        options: { validHours: 3, maxUses: 1 },
      })
      expect(parseLinkForm({ amount: "14", unit: "days", uses: "50" })).toEqual({
        ok: true,
        options: { validHours: 336, maxUses: 50 },
      })
    })

    it("says what is out of range: 1 hour to 14 days, 1–50 people", () => {
      expect(parseLinkForm({ amount: "15", unit: "days", uses: "51" })).toEqual({
        ok: false,
        validity: "Zadej celé číslo: 1 hodina až 14 dní.",
        uses: "Zadej celé číslo od 1 do 50.",
      })
      expect(parseLinkForm({ amount: "0", unit: "hours", uses: "10" })).toMatchObject({
        ok: false,
        validity: "Zadej celé číslo: 1 hodina až 14 dní.",
      })
      expect(parseLinkForm({ amount: "1,5", unit: "days", uses: "" })).toMatchObject({
        ok: false,
        uses: "Zadej celé číslo od 1 do 50.",
      })
    })
  })
})

describe("a code that leads nowhere any more (QA-A095)", () => {
  it("tells a visitor at once", () => {
    expect(isInviteInvalidAtOnce(null, false)).toBe(true)
  })

  it("signed in, goes on to the accept, which lands a member on their group", () => {
    expect(isInviteInvalidAtOnce(null, true)).toBe(false)
  })

  it("a lookup that failed or found the invite is not „neplatí“", () => {
    expect(isInviteInvalidAtOnce(undefined, false)).toBe(false)
    expect(isInviteInvalidAtOnce({ groupId: "g1" }, false)).toBe(false)
  })
})
