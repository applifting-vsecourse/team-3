import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { QuickPickFilter, type QuickPickOption } from "@/features/events/components/QuickPickFilter"

const options: QuickPickOption[] = [
  { pick: undefined, label: "Všechny akce", description: "Všechny nadcházející akce", count: 4 },
  {
    pick: "tady-chybis",
    label: "Tady chybíš",
    description: "Těmhle akcím ještě chybí lidi do minima",
    count: 3,
  },
  { pick: "tento-vikend", label: "Tento víkend", description: "So 24. – Ne 25. 10.", count: 9 },
]

function stubMatchMedia(isDesktop: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: isDesktop,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

// vaul's bottom panel captures the pointer, which jsdom lacks
beforeAll(() => {
  Object.defineProperty(Element.prototype, "setPointerCapture", {
    value: () => undefined,
    configurable: true,
  })
})
afterEach(() => vi.unstubAllGlobals())

describe("QuickPickFilter (#349, Figma A-02r, A-02rd)", () => {
  it("names the chip „Rychlé filtry“, with a pick on its name and count", () => {
    stubMatchMedia(true)
    const { rerender } = render(
      <QuickPickFilter
        options={options}
        value={undefined}
        onSelect={vi.fn()}
      />,
    )
    expect(screen.getByRole("button", { name: "Rychlé filtry" })).toHaveTextContent("Rychlé filtry")

    rerender(
      <QuickPickFilter
        options={options}
        value="tady-chybis"
        onSelect={vi.fn()}
      />,
    )
    expect(
      screen.getByRole("button", { name: "Rychlé filtry: Tady chybíš · 3" }),
    ).toHaveTextContent("Tady chybíš · 3")
  })

  it("desktop: a menu, the pick checked, each option described by its line", async () => {
    stubMatchMedia(true)
    const onSelect = vi.fn()
    render(
      <QuickPickFilter
        options={options}
        value="tady-chybis"
        onSelect={onSelect}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: /^Rychlé filtry/ }))
    const picked = screen.getByRole("menuitemradio", { name: "Tady chybíš · 3" })
    expect(picked).toBeChecked()
    expect(picked).toHaveAccessibleDescription("Těmhle akcím ještě chybí lidi do minima")
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Všechny akce · 4" }))
    expect(onSelect).toHaveBeenCalledWith(undefined)
    expect(screen.queryByRole("menu")).not.toBeInTheDocument()
  })

  it("a hand-changed filter leaves no option checked", async () => {
    stubMatchMedia(true)
    render(
      <QuickPickFilter
        options={options}
        value={null}
        onSelect={vi.fn()}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Rychlé filtry" }))
    for (const option of screen.getAllByRole("menuitemradio")) expect(option).not.toBeChecked()
  })

  it("phone: a bottom panel titled „Rychlé filtry“; a pick applies and closes it", async () => {
    stubMatchMedia(false)
    const onSelect = vi.fn()
    render(
      <QuickPickFilter
        options={options}
        value={undefined}
        onSelect={onSelect}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Rychlé filtry" }))
    const panel = await screen.findByRole("dialog", { name: "Rychlé filtry" })
    expect(screen.getByRole("button", { name: "Všechny akce · 4" })).toHaveAttribute(
      "aria-current",
      "true",
    )
    expect(panel).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Tento víkend · 9" }))
    expect(onSelect).toHaveBeenCalledWith("tento-vikend")
  })
})
