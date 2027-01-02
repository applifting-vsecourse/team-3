import { useState } from "react"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ActivityCategory } from "@/lib/catalog/catalogSchemas"

import { InterestsDialog } from "./InterestsDialog"

const categories: ActivityCategory[] = [
  {
    id: "teams",
    slug: "tymove-sporty",
    name: "Týmové sporty",
    icon: "ball",
    activities: [
      { id: "volleyball", slug: "volejbal", name: "Volejbal", keywords: [] },
      { id: "floorball", slug: "florbal", name: "Florbal", keywords: [] },
    ],
  },
  {
    id: "games",
    slug: "hry",
    name: "Hry",
    icon: "board-game",
    activities: [{ id: "board-games", slug: "deskove-hry", name: "Deskové hry", keywords: [] }],
  },
]
type Picked = { id: string; name: string }
const FLOORBALL = { id: "floorball", name: "Florbal" }
const many = (count: number): Picked[] =>
  Array.from({ length: count }, (_, index) => ({ id: `a${index}`, name: `Zájem ${index}` }))

/** A wide window with a mouse, or a phone; jsdom has neither, nor what vaul's panel captures. */
const stubDevice = (isDesktop: boolean) => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: isDesktop && !query.includes("reduce"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }))
  Object.defineProperty(Element.prototype, "setPointerCapture", {
    value: vi.fn(),
    configurable: true,
  })
}

const open = async (initial: Picked[] = [], limit = 50) => {
  function Harness() {
    const [picked, setPicked] = useState(initial)
    const remove = (id: string) => setPicked((now) => now.filter((item) => item.id !== id))
    return (
      <InterestsDialog
        categories={categories}
        picked={picked}
        limit={limit}
        isDisabled={false}
        onToggle={({ id, name }) =>
          picked.some((item) => item.id === id)
            ? remove(id)
            : setPicked((now) => [...now, { id, name }])
        }
        onRemove={remove}
      />
    )
  }
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(screen.getByRole("button", { name: "Upravit zájmy" }))
  return { user, dialog: await screen.findByRole("dialog", { name: "Zájmy" }) }
}

describe("InterestsDialog", () => {
  beforeEach(() => stubDevice(true))
  afterEach(() => vi.unstubAllGlobals())

  it("on a phone a panel with the title focused, not the search with its keyboard", async () => {
    stubDevice(false)
    const { dialog } = await open()

    expect(within(dialog).getByRole("button", { name: "Zavřít" })).toBeInTheDocument()
    await waitFor(() =>
      expect(within(dialog).getByRole("heading", { name: "Zájmy" })).toHaveFocus(),
    )
  })

  it("Esc closes it, keeps what was picked and leads the focus back", async () => {
    const { user, dialog } = await open()
    await user.click(within(dialog).getByRole("button", { name: "Hry" }))
    await user.click(within(dialog).getByRole("button", { name: "Deskové hry" }))

    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(screen.getByRole("button", { name: "Upravit zájmy" })).toHaveFocus()
    await user.click(screen.getByRole("button", { name: "Upravit zájmy" }))

    expect(await screen.findByRole("button", { name: "Odebrat zájem Deskové hry" })).toBeVisible()
  })

  it("a category first, with how many of its activities are picked, then its activities", async () => {
    const { user, dialog } = await open([FLOORBALL])

    expect(within(dialog).getByRole("heading", { name: "Vyber okruh" })).toBeInTheDocument()
    // a category opens, it isn't picked
    expect(within(dialog).getByRole("button", { name: "Hry" })).not.toHaveAttribute("aria-pressed")
    await user.click(within(dialog).getByRole("button", { name: "Týmové sporty · 1" }))

    // the card is gone: the focus is at the new step's start
    expect(within(dialog).getByRole("heading", { name: "Týmové sporty" })).toHaveFocus()
    expect(within(dialog).getByRole("button", { name: "Florbal" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    await user.click(within(dialog).getByRole("button", { name: "Volejbal" }))
    expect(within(dialog).getByRole("status")).toHaveTextContent("Vybráno 2")

    await user.click(within(dialog).getByRole("button", { name: "Všechny okruhy" }))
    expect(within(dialog).getByRole("heading", { name: "Vyber okruh" })).toHaveFocus()
    expect(within(dialog).getByRole("button", { name: "Týmové sporty · 2" })).toBeInTheDocument()
  })

  it("keyboard selection gives the activity a lime border and keeps focus on its card", async () => {
    const { user, dialog } = await open()
    await user.click(within(dialog).getByRole("button", { name: "Hry" }))
    const card = within(dialog).getByRole("button", { name: "Deskové hry" })
    card.focus()
    await user.keyboard("{Enter}")

    expect(card).toHaveFocus()
    expect(card).toHaveAttribute("aria-pressed", "true")
    expect(card).toHaveClass("border-primary", "ring-primary-edge", "focus-visible:ring-offset-2")

    await user.keyboard("{Enter}")
    expect(card).toHaveFocus()
    expect(card).toHaveAttribute("aria-pressed", "false")
    expect(card).not.toHaveClass("border-primary")
  })

  it("a cross takes a pick back and the focus stays in the dialog", async () => {
    const { user, dialog } = await open([FLOORBALL])

    await user.click(within(dialog).getByRole("button", { name: "Odebrat zájem Florbal" }))

    expect(within(dialog).getByRole("status")).toHaveTextContent("Vybráno 0")
    expect(within(dialog).getByRole("status")).toHaveFocus()
  })

  it("the search goes through all the categories", async () => {
    const { user, dialog } = await open()
    await user.click(within(dialog).getByRole("button", { name: "Hry" }))
    await user.type(within(dialog).getByRole("searchbox"), "bal")

    expect(within(dialog).getByRole("heading", { name: "Výsledky pro „bal“" })).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Volejbal" })).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Florbal" })).toBeInTheDocument()
    expect(within(dialog).queryByRole("button", { name: "Deskové hry" })).not.toBeInTheDocument()
    expect(within(dialog).getByText("Nalezené aktivity: 2")).toHaveAttribute("aria-live", "polite")

    // cleared, the category open before is back
    await user.clear(within(dialog).getByRole("searchbox"))
    expect(within(dialog).getByRole("heading", { name: "Hry" })).toBeInTheDocument()
  })

  it("nothing found: says so and leads to all the categories", async () => {
    const { user, dialog } = await open()
    await user.type(within(dialog).getByRole("searchbox"), "kvadriatlon")

    expect(
      within(dialog).getByRole("heading", { name: "Tohle hledání nic nenašlo" }),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole("button", { name: "Všechny okruhy" }))

    expect(within(dialog).getByRole("searchbox")).toHaveValue("")
    expect(within(dialog).getByRole("heading", { name: "Vyber okruh" })).toHaveFocus()
  })

  it("at the limit says why and lets only a picked one go", async () => {
    const { user, dialog } = await open([FLOORBALL], 1)

    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "Vybráno 1 z 1Víc než 1 zájmů vybrat nejde. Některý odeber a pak přidej jiný.",
    )
    await user.click(within(dialog).getByRole("button", { name: "Týmové sporty · 1" }))
    expect(within(dialog).getByRole("button", { name: "Volejbal" })).toBeDisabled()
    await user.click(within(dialog).getByRole("button", { name: "Florbal" }))
    expect(within(dialog).getByRole("button", { name: "Volejbal" })).toBeEnabled()
  })

  it.each([
    [8, 8],
    [9, 4],
  ])("of %i picked shows %i before „Zobrazit všech“", async (count, shown) => {
    const { dialog } = await open(many(count))

    expect(within(dialog).getAllByRole("button", { name: /^Odebrat/ })).toHaveLength(shown)
  })

  it("a long list is cut and „Zobrazit všech 50“ shows the rest", async () => {
    const { user, dialog } = await open(many(50))
    const chips = () =>
      within(within(dialog).getByRole("list", { name: "Vybrané zájmy" })).getAllByRole("button", {
        name: /^Odebrat/,
      })

    expect(chips()).toHaveLength(4)
    await user.click(within(dialog).getByRole("button", { name: "Zobrazit všech 50" }))

    expect(chips()).toHaveLength(50)
    expect(within(dialog).getByRole("status")).toHaveFocus()
  })
})
