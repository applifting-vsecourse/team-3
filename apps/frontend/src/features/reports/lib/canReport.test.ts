import { describe, expect, it } from "vitest"

import { canReportEvent, canReportUser } from "@/features/reports/lib/canReport"

const event = { organizer: { id: "org" }, canManage: false, status: "published" }
const verified = { emailVerified: true, ageConfirmedAt: "2026-01-01T00:00:00.000Z" }
const eva = { id: "eva", role: "user", ...verified }

describe("where „Nahlásit“ shows (#542)", () => {
  it("a signed-in visitor of someone else's event reports it, a cancelled one too", () => {
    expect(canReportEvent(event, eva)).toBe(true)
    expect(canReportEvent({ ...event, status: "cancelled" }, eva)).toBe(true)
  })

  it("not the organizer, nor a group's admin who manages it", () => {
    expect(canReportEvent(event, { id: "org", role: "user", ...verified })).toBe(false)
    expect(canReportEvent({ ...event, canManage: true }, eva)).toBe(false)
  })

  it("nobody signed out, and not the superadmin", () => {
    expect(canReportEvent(event, null)).toBe(false)
    expect(canReportEvent(event, undefined)).toBe(false)
    expect(canReportEvent(event, { id: "admin", role: "admin", ...verified })).toBe(false)
  })

  it("someone else's profile, never one's own", () => {
    expect(canReportUser("petr", eva)).toBe(true)
    expect(canReportUser("eva", eva)).toBe(false)
    expect(canReportUser("petr", null)).toBe(false)
    expect(canReportUser("petr", { id: "admin", role: "admin", ...verified })).toBe(false)
  })

  // review #545: the API (VerifiedUserGuard) refuses them with 403 only after the dialog
  it("not before the e-mail is verified and the age confirmed", () => {
    expect(canReportEvent(event, { ...eva, emailVerified: false })).toBe(false)
    expect(canReportEvent(event, { ...eva, ageConfirmedAt: null })).toBe(false)
    expect(canReportEvent(event, { id: "eva", role: "user", emailVerified: true })).toBe(false)
    expect(canReportUser("petr", { ...eva, emailVerified: false })).toBe(false)
    expect(canReportUser("petr", { ...eva, ageConfirmedAt: null })).toBe(false)
  })
})
