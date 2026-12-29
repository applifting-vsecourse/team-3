import { describe, expect, it } from "vitest"

import { pageToReturnTo } from "./pageToReturnTo"

describe("pageToReturnTo", () => {
  it("stays on a page with rows, and on an empty first page", () => {
    expect(pageToReturnTo({ rowCount: 3, total: 23, page: 2, pageSize: 20 })).toBeUndefined()
    expect(pageToReturnTo({ rowCount: 0, total: 0, page: 1, pageSize: 20 })).toBeUndefined()
  })

  it("names the last page with rows from past the end", () => {
    expect(pageToReturnTo({ rowCount: 0, total: 40, page: 9, pageSize: 20 })).toBe(2)
    expect(pageToReturnTo({ rowCount: 0, total: 41, page: 9, pageSize: 20 })).toBe(3)
  })

  it("names the first page when nothing is left", () => {
    expect(pageToReturnTo({ rowCount: 0, total: 0, page: 2, pageSize: 20 })).toBe(1)
  })
})
