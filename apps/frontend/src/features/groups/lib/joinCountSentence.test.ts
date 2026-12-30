import { describe, expect, it } from "vitest"

import { joinCountSentence } from "./joinCountSentence"

describe("joinCountSentence (review #704)", () => {
  it.each([
    [1, "Do skupiny se přidá 1 člověk."],
    [3, "Do skupiny se přidají 3 lidé."],
    [5, "Do skupiny se přidá 5 lidí."],
  ])("%i", (count, sentence) => {
    expect(joinCountSentence(count)).toBe(sentence)
  })
})
