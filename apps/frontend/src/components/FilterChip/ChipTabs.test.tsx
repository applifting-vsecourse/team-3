import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ChipTabs, ChipTabsItem } from "@/components/FilterChip/ChipTabs"
import { FilterChip } from "@/components/FilterChip/FilterChip"
import { Tabs } from "@/components/ui/tabs"

const classesOf = (element: HTMLElement) => element.className.split(/\s+/).filter(Boolean)

const renderChips = (onValueChange = vi.fn()) =>
  render(
    <Tabs
      value="prihlasen"
      onValueChange={onValueChange}
    >
      <ChipTabs aria-label="Moje akce">
        <ChipTabsItem
          value="prihlasen"
          count={4}
        >
          Přihlášen
        </ChipTabsItem>
        <ChipTabsItem
          value="poradam"
          count={5}
        >
          Pořádám
        </ChipTabsItem>
      </ChipTabs>
    </Tabs>,
  )

describe("ChipTabs (#304)", () => {
  it("are tabs named with their count, the chosen one selected", () => {
    renderChips()

    expect(screen.getByRole("tablist", { name: "Moje akce" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Přihlášen · 4" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    expect(screen.getByRole("tab", { name: "Pořádám · 5" })).toHaveAttribute(
      "aria-selected",
      "false",
    )
  })

  it("picking a chip asks for its tab", async () => {
    const onValueChange = vi.fn()
    renderChips(onValueChange)

    await userEvent.click(screen.getByRole("tab", { name: "Pořádám · 5" }))

    expect(onValueChange).toHaveBeenCalledWith("poradam")
  })

  // jsdom can't run the Tailwind cascade, so this checks the class names: the active chip must
  // carry every class a selected FilterChip adds, behind data-[state=active].
  it("the active chip restates every class of a selected FilterChip, without the kit's shadow", () => {
    render(
      <>
        <FilterChip>Termín</FilterChip>
        <FilterChip isSelected>Dnes</FilterChip>
      </>,
    )
    const unselected = new Set(classesOf(screen.getByRole("button", { name: "Termín" })))
    const selectedOnly = classesOf(screen.getByRole("button", { name: "Dnes" })).filter(
      (c) => !unselected.has(c),
    )
    renderChips()
    const active = screen.getByRole("tab", { name: "Přihlášen · 4" })

    expect(selectedOnly).toContain("bg-foreground")
    expect(classesOf(active)).toEqual(
      expect.arrayContaining(selectedOnly.map((c) => `data-[state=active]:${c}`)),
    )
    expect(classesOf(active)).not.toContain(
      "group-data-[variant=default]/tabs-list:data-[state=active]:shadow-sm",
    )
    expect(classesOf(active)).not.toContain("data-[state=active]:bg-background")
  })

  // #546: with Uložené the fourth chip on Moje is off a 390 px screen – the right edge fades
  // (useEdgeFade, QA-18) so the strip says there is more
  describe("a strip wider than the screen", () => {
    afterEach(() => vi.restoreAllMocks())

    it("fades its right edge", () => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(358)
      vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(470)
      renderChips()

      const strip = screen.getByRole("tablist", { name: "Moje akce" })
      expect(strip).toHaveAttribute("data-fade", "end")
      expect(strip.className).toContain(
        "[mask-image:linear-gradient(to_left,transparent,black_2rem)]",
      )
    })

    it("everything fits: nothing fades", () => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(358)
      vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(358)
      renderChips()

      expect(screen.getByRole("tablist", { name: "Moje akce" })).not.toHaveAttribute("data-fade")
    })
  })

  describe("the active chip of a strip wider than the screen", () => {
    const STRIP = 358
    const WIDTH = 120
    /** The chips, or with "strip" the strip itself, got another size. */
    let resized: (what?: "chips" | "strip") => void
    const disconnect = vi.fn()
    /** Where the strip's content starts: Uložené, the fourth of 120 px chips, is at 360–480. */
    let chipsBefore = 0

    beforeEach(() => {
      chipsBefore = 0
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(callback: (entries: { target: Element }[]) => void) {
            const before = resized
            resized = (what = "chips") => {
              before(what)
              const strip = screen.getByRole("tablist")
              callback([{ target: what === "strip" ? strip : strip.children[0]! }])
            }
          }
          observe = vi.fn()
          unobserve = vi.fn()
          disconnect = disconnect
        },
      )
      resized = () => undefined
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(STRIP)
      vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(
        () => 4 * WIDTH + chipsBefore,
      )
      // jsdom allows scrolling beyond the last chip, where a browser stops and the fade ends.
      const offsets = new WeakMap<HTMLElement, number>()
      vi.spyOn(HTMLElement.prototype, "scrollLeft", "get").mockImplementation(function (
        this: HTMLElement,
      ) {
        return offsets.get(this) ?? 0
      })
      vi.spyOn(HTMLElement.prototype, "scrollLeft", "set").mockImplementation(function (
        this: HTMLElement,
        value: number,
      ) {
        offsets.set(this, Math.max(0, Math.min(value, this.scrollWidth - this.clientWidth)))
      })
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
        this: HTMLElement,
      ) {
        const strip = this.closest("[role=tablist]")
        if (!strip || strip === this) return new DOMRect(0, 0, STRIP, 40)
        const index = [...strip.children].indexOf(this)
        return new DOMRect(chipsBefore + index * WIDTH - strip.scrollLeft, 0, WIDTH, 40)
      })
    })
    afterEach(() => {
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    })

    const strip = (value: string) => (
      <Tabs value={value}>
        <ChipTabs aria-label="Moje akce">
          {["prihlasen", "poradam", "probehle", "ulozene"].map((name) => (
            <ChipTabsItem
              key={name}
              value={name}
            >
              {name}
            </ChipTabsItem>
          ))}
        </ChipTabs>
      </Tabs>
    )
    /** The left and right edge of the chip on the screen. */
    const edges = (name: string) => {
      const { left, right } = screen.getByRole("tab", { name }).getBoundingClientRect()
      return [left, right]
    }

    it("is in view, clear of the fade, when the page opens at it", () => {
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView")
      render(strip("ulozene"))

      expect(edges("ulozene")).toEqual([STRIP - WIDTH, STRIP])
      const list = screen.getByRole("tablist")
      fireEvent.scroll(list)
      expect(list).toHaveAttribute("data-fade", "start")
      // sideways only, and the focus stays where it was
      expect(list.scrollTop).toBe(0)
      expect(scrollIntoView).not.toHaveBeenCalled()
      expect(document.body).toHaveFocus()
    })

    it("stays in view once the counts widen the chips before it", () => {
      render(strip("ulozene"))
      chipsBefore = 40
      resized()

      expect(edges("ulozene")).toEqual([STRIP - WIDTH, STRIP])
    })

    it("comes into view when the page picks another one", async () => {
      const { rerender } = render(strip("ulozene"))
      rerender(strip("prihlasen"))

      await waitFor(() => expect(edges("prihlasen")[0]).toBeGreaterThanOrEqual(0))
    })

    describe("once the user has scrolled the strip away", () => {
      const scrolledAway = (input: "touchMove" | "wheel" = "touchMove") => {
        const view = render(strip("ulozene"))
        fireEvent[input](screen.getByRole("tablist"))
        screen.getByRole("tablist").scrollLeft = 0
        fireEvent.scroll(screen.getByRole("tablist"))
        return view
      }

      it.each(["touchMove", "wheel"] as const)("new counts leave it there (%s)", (input) => {
        scrolledAway(input)
        chipsBefore = 40
        resized()
        resized()

        expect(screen.getByRole("tablist").scrollLeft).toBe(0)
      })

      it("a turned phone shows the active chip again, and it follows the counts again", () => {
        scrolledAway()
        resized("strip")
        expect(edges("ulozene")).toEqual([STRIP - WIDTH, STRIP])

        chipsBefore = 40
        resized()
        expect(edges("ulozene")).toEqual([STRIP - WIDTH, STRIP])
      })

      it("another picked chip comes into view", async () => {
        const { rerender } = scrolledAway()
        rerender(strip("probehle"))

        await waitFor(() => expect(edges("probehle")).toEqual([STRIP - 32 - WIDTH, STRIP - 32]))
      })

      it("the keyboard back on the active chip brings it into view", () => {
        scrolledAway()
        act(() => screen.getByRole("tab", { name: "ulozene" }).focus({ preventScroll: true }))

        expect(edges("ulozene")).toEqual([STRIP - WIDTH, STRIP])
      })
    })

    it("the router putting the strip back after a navigation isn't the user's scroll", () => {
      render(strip("ulozene"))
      screen.getByRole("tablist").scrollLeft = 0
      fireEvent.scroll(screen.getByRole("tablist"))
      resized()

      expect(edges("ulozene")).toEqual([STRIP - WIDTH, STRIP])
    })

    it("leaves no observer or listener behind", () => {
      const removed = vi.spyOn(HTMLElement.prototype, "removeEventListener")
      const { unmount } = render(strip("ulozene"))
      disconnect.mockClear()
      unmount()

      // the edge fade's and this one's
      expect(disconnect).toHaveBeenCalledTimes(2)
      const names = removed.mock.calls.map(([name]) => name)
      expect(names.filter((name) => name === "scroll")).toHaveLength(2)
      expect(names).toEqual(expect.arrayContaining(["touchmove", "wheel", "focusin"]))
    })

    it("already in view: the strip doesn't move", () => {
      render(strip("poradam"))

      expect(screen.getByRole("tablist").scrollLeft).toBe(0)
    })
  })

  it("scroll only sideways, so a wheel or a finger can't cut the chips' tops off", () => {
    renderChips()

    expect(screen.getByRole("tablist", { name: "Moje akce" })).toHaveClass(
      "overflow-x-auto",
      "overflow-y-hidden",
    )
    // the kit's underline sat 5 px below the chip and made the strip taller than itself
    expect(screen.getByRole("tab", { name: "Přihlášen · 4" })).toHaveClass("after:hidden")
  })
})
