import { fireEvent, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { Partner } from "@/features/partners/api/partnersSchemas"
import { PartnerCard } from "@/features/partners/components/PartnerCard"

const partner = (changes: Partial<Partner> = {}): Partner => ({
  id: "tomas",
  nickname: "Tomáš Novák",
  photoKey: null,
  distanceBandKm: 5,
  sharedInterests: [{ id: "volejbal", name: "Volejbal", slug: "volejbal" }],
  otherInterests: [],
  hasRequestedMe: false,
  mutualFriendsCount: null,
  sharedEventsCount: 0,
  ...changes,
})

const card = async (changes: Partial<Partner> = {}) => {
  await renderWithRouter(
    <PartnerCard
      partner={partner(changes)}
      nameId="name"
    />,
  )
  return screen.getByRole("article", { name: changes.nickname ?? "Tomáš Novák" })
}

it("lets a long nickname wrap without widening the deck on a phone", async () => {
  const nickname = "W".repeat(30)
  const article = await card({ nickname })

  expect(within(article).getByRole("heading", { name: nickname })).toHaveClass("wrap-anywhere")
})

describe("PartnerCard: společní přátelé (#473)", () => {
  it("shows how many, under Oba vás baví, with the icon hidden from screen readers", async () => {
    const article = await card({ mutualFriendsCount: 3 })

    const line = within(article).getByText("3 společní přátelé")
    expect(line.tagName).toBe("P")
    expect(line.querySelector("svg")).toHaveAttribute("aria-hidden", "true")
    const heading = within(article).getByText("Oba vás baví")
    expect(heading.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("5 and more in the genitive plural", async () => {
    const article = await card({ mutualFriendsCount: 5 })

    expect(within(article).getByText("5 společných přátel")).toBeInTheDocument()
  })

  it("nothing below two: no line, no „0 společných přátel“", async () => {
    const article = await card({ mutualFriendsCount: null })

    expect(within(article).queryByText(/společn\S* přátel/)).not.toBeInTheDocument()
  })
})

describe("PartnerCard: společné akce (PO 29. 11.)", () => {
  it.each([
    [1, "Společně na 1 akci"],
    [3, "Společně na 3 akcích"],
    [7, "Společně na 7 akcích"],
  ])("%i past events together read „%s“", async (count, label) => {
    const article = await card({ sharedEventsCount: count })

    expect(within(article).getByText(label)).toBeInTheDocument()
  })

  it("comes after what we both like and before the mutual friends, its icon hidden", async () => {
    const article = await card({ sharedEventsCount: 2, mutualFriendsCount: 3 })

    const line = within(article).getByText("Společně na 2 akcích")
    expect(line.tagName).toBe("P")
    expect(line.querySelector("svg")).toHaveAttribute("aria-hidden", "true")
    const friends = within(article).getByText("3 společní přátelé")
    const heading = within(article).getByText("Oba vás baví")
    expect(line.compareDocumentPosition(friends) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(heading.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("nothing at zero: no „na 0 akcích“", async () => {
    const article = await card({ sharedEventsCount: 0 })

    expect(within(article).queryByText(/Společně na/)).not.toBeInTheDocument()
  })

  it("never names the events, only how many", async () => {
    const article = await card({ sharedEventsCount: 2 })

    expect(within(article).queryAllByRole("link")).toHaveLength(1) // the name only
  })
})

describe("PartnerCard: the reasons", () => {
  it("„Proč se k sobě hodíte“ leads them, the other interests come last", async () => {
    const article = await card({
      sharedEventsCount: 2,
      mutualFriendsCount: 3,
      otherInterests: [{ id: "beh", name: "Běh", slug: "beh" }],
    })

    expect(
      within(article).getByRole("heading", { level: 4, name: "Proč se k sobě hodíte" }),
    ).toBeInTheDocument()
    const texts = [
      "Proč se k sobě hodíte",
      "Oba vás baví",
      "Společně na 2 akcích",
      "3 společní přátelé",
      "Další zájmy",
    ]
    const positions = texts.map((text) => article.textContent.indexOf(text))
    expect(positions).not.toContain(-1)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })

  it("five interests at most, the rest as a number", async () => {
    const interests = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, index) => ({
        id: `${prefix}${index}`,
        name: `${prefix} ${index}`,
        slug: "volejbal",
      }))
    const article = await card({
      sharedInterests: interests("Společný", 3),
      otherInterests: interests("Další", 4),
    })

    expect(
      within(within(article).getByRole("list", { name: "Oba vás baví" })).getAllByRole("listitem"),
    ).toHaveLength(3)
    expect(within(article).getByRole("list", { name: "Další zájmy" })).toHaveTextContent(
      "a další 2",
    )
  })

  it("more than five in common: the number stands with them, not among the others", async () => {
    const article = await card({
      sharedInterests: Array.from({ length: 7 }, (_, index) => ({
        id: `s${index}`,
        name: `Společný ${index}`,
        slug: "volejbal",
      })),
    })

    expect(within(article).getByRole("list", { name: "Oba vás baví" })).toHaveTextContent(
      "a další 2",
    )
    expect(within(article).queryByText("Další zájmy")).not.toBeInTheDocument()
  })
})

describe("PartnerCard: profile photo", () => {
  const picture = (article: HTMLElement) => article.querySelector("img")

  it("shows the person's own photo and no initials over it", async () => {
    const article = await card({ photoKey: "tomas-photo" })

    expect(picture(article)?.getAttribute("src")).toMatch(/\/images\/tomas-photo$/)
    expect(picture(article)?.getAttribute("srcset")).toMatch(/\/tomas-photo\/small 480w, /)
    expect(picture(article)).toHaveAttribute("sizes")
    expect(within(article).queryByText("TN")).not.toBeInTheDocument()
  })

  it("without a photo: the activity in common and the initials", async () => {
    const article = await card({ photoKey: null })

    expect(picture(article)?.getAttribute("src")).toMatch(/volejbal/)
    expect(within(article).getByText("TN")).toBeInTheDocument()
  })

  it("a photo that fails to load falls back the same way", async () => {
    const article = await card({ photoKey: "gone" })
    fireEvent.error(picture(article)!)

    expect(picture(article)?.getAttribute("src")).toMatch(/volejbal/)
    expect(within(article).getByText("TN")).toBeInTheDocument()
  })
})
