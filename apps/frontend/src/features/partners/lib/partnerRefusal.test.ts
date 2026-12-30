import { describe, expect, it, vi } from "vitest"

import { requestRefusal, skipRefusal, statusOf } from "@/features/partners/lib/partnerRefusal"

vi.mock("@/lib/api-client", () => ({
  apiErrorCode: (error: unknown) => (error as { code?: string }).code,
}))

const refused = (status: number) => ({ response: { status } })

describe("statusOf", () => {
  it("the HTTP status of a refusal, nothing for a network failure", () => {
    expect(statusOf(refused(404))).toBe(404)
    expect(statusOf(new Error("offline"))).toBeUndefined()
    expect(statusOf(null)).toBeUndefined()
  })
})

describe("requestRefusal", () => {
  it.each([
    [404, "gone"],
    [409, "done"],
    [429, "limit"],
    [500, "retry"],
  ] as const)("%i: %s", (status, refusal) => {
    expect(requestRefusal(refused(status))).toBe(refusal)
  })

  it("409 NO_REQUEST: the request to accept was withdrawn, not done", () => {
    expect(requestRefusal({ ...refused(409), code: "NO_REQUEST" })).toBe("withdrawn")
  })

  it("a network failure is tried again", () => {
    expect(requestRefusal(new Error("offline"))).toBe("retry")
  })
})

describe("skipRefusal", () => {
  it("only a gone account keeps the card away", () => {
    expect(skipRefusal(refused(404))).toBe("gone")
    expect(skipRefusal(refused(409))).toBe("retry")
    expect(skipRefusal(new Error("offline"))).toBe("retry")
  })
})
