import { describe, expect, it } from "vitest"

import { commonGroundLine, mutualFriendsLabel, sharedEventsLabel } from "./commonGround"

describe("sharedEventsLabel (PO 29. 11.)", () => {
  it.each([
    [1, "Společně na 1 akci"],
    [2, "Společně na 2 akcích"],
    [4, "Společně na 4 akcích"],
    [5, "Společně na 5 akcích"],
    [11, "Společně na 11 akcích"],
    [21, "Společně na 21 akcích"],
  ])("%i → %s", (count, label) => {
    expect(sharedEventsLabel(count)).toBe(label)
  })
})

describe("mutualFriendsLabel (#473)", () => {
  it.each([
    [2, "2 společní přátelé"],
    [4, "4 společní přátelé"],
    [5, "5 společných přátel"],
    [21, "21 společných přátel"],
    [22, "22 společných přátel"],
    [25, "25 společných přátel"],
  ])("%i → %s", (count, label) => {
    expect(mutualFriendsLabel(count)).toBe(label)
  })
})

describe("commonGroundLine (#608)", () => {
  it.each([
    [2, 1, "2 společní přátelé · Společně na 1 akci"],
    [7, 3, "7 společných přátel · Společně na 3 akcích"],
    [3, null, "3 společní přátelé"],
    [null, 2, "Společně na 2 akcích"],
  ])("%s přátel, %s akcí → %s", (friends, events, line) => {
    expect(commonGroundLine(friends, events)).toBe(line)
  })

  it("a part that is null or under its threshold is left out, and with neither there is no line", () => {
    expect(commonGroundLine(null, null)).toBeNull()
    // one friend would name them: even if the API slipped, the line doesn't say it
    expect(commonGroundLine(1, null)).toBeNull()
    expect(commonGroundLine(0, 0)).toBeNull()
    expect(commonGroundLine(1, 1)).toBe("Společně na 1 akci")
  })
})
