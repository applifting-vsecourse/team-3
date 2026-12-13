import { describe, expect, it } from "vitest"

import { deckStatus } from "@/features/partners/lib/partnerDeckStatus"

const settled = {
  isError: false,
  isPending: false,
  hasNextPage: false,
  isFetchingNextPage: false,
  hasCard: true,
}

describe("deckStatus", () => {
  it("the cards while there is one, also through a failed refetch", () => {
    expect(deckStatus(settled)).toBe("cards")
    expect(deckStatus({ ...settled, isError: true })).toBe("cards")
  })

  it("failed only with no card to show", () => {
    expect(deckStatus({ ...settled, isError: true, hasCard: false })).toBe("failed")
  })

  it("loading at first, and with no card while more pages come", () => {
    expect(deckStatus({ ...settled, isPending: true, hasCard: false })).toBe("loading")
    expect(deckStatus({ ...settled, hasCard: false, hasNextPage: true })).toBe("loading")
    expect(deckStatus({ ...settled, hasCard: false, isFetchingNextPage: true })).toBe("loading")
  })

  it("empty when the last page is through", () => {
    expect(deckStatus({ ...settled, hasCard: false })).toBe("empty")
  })
})
