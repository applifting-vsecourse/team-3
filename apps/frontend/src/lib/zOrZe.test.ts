import { describe, expect, it } from "vitest"

import { zOrZe } from "./zOrZe"

describe("zOrZe", () => {
  it("„z“ or „ze“ by how the number is read", () => {
    expect(
      [2, 3, 4, 5, 6, 7, 8, 12, 13, 16, 17, 20, 30, 41, 60, 100].map((n) => `${zOrZe(n)} ${n}`),
    ).toEqual([
      "ze 2",
      "ze 3",
      "ze 4",
      "z 5",
      "ze 6",
      "ze 7",
      "z 8",
      "z 12",
      "ze 13",
      "ze 16",
      "ze 17",
      "z 20",
      "ze 30",
      "ze 41",
      "ze 60",
      "ze 100",
    ])
  })
})
