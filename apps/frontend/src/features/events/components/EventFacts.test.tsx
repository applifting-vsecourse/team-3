import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { expectValidDescriptionList } from "@/test/expectValidDescriptionList"

import { EventFacts } from "@/features/events/components/EventFacts"
import { anEventDetail } from "@/features/events/test/anEvent"

/** The value of the fact named `label`: its <dd>. */
const fact = (label: string) => screen.getByText(label).closest("div")!.querySelector("dd")

describe("EventFacts: practical facts (#543)", () => {
  it("adds price, level and what to bring after Kdy / Kde / Přihlašování", () => {
    render(
      <EventFacts
        event={{
          ...anEventDetail(),
          priceCzk: 1200,
          level: "intermediate",
          whatToBring: "Sálová obuv, pití",
        }}
      />,
    )

    // toHaveTextContent folds the no-break space of the grouping into a plain one
    expect(fact("Cena")).toHaveTextContent("1 200 Kč na osobu")
    expect(fact("Úroveň")).toHaveTextContent("Středně pokročilí")
    expect(fact("Co s sebou")).toHaveTextContent("Sálová obuv, pití")
    const labels = [...screen.getByText("Kdy").closest("dl")!.querySelectorAll("dt")].map(
      (dt) => dt.textContent,
    )
    expect(labels).toEqual(["Kdy", "Kde", "Přihlašování", "Cena", "Úroveň", "Co s sebou"])
    expectValidDescriptionList(screen.getByText("Kdy").closest("dl")!)
  })

  it("a price of 0 is „Zdarma“", () => {
    render(<EventFacts event={{ ...anEventDetail(), priceCzk: 0 }} />)

    expect(fact("Cena")).toHaveTextContent("Zdarma")
  })

  it("shows nothing that wasn't given — an unknown price is never „Zdarma“", () => {
    render(
      <EventFacts event={{ ...anEventDetail(), priceCzk: null, level: null, whatToBring: null }} />,
    )

    expect(screen.queryByText("Cena")).not.toBeInTheDocument()
    expect(screen.queryByText("Zdarma")).not.toBeInTheDocument()
    expect(screen.queryByText("Úroveň")).not.toBeInTheDocument()
    expect(screen.queryByText("Co s sebou")).not.toBeInTheDocument()
  })

  it("an older answer without the fields shows the facts as before", () => {
    render(<EventFacts event={anEventDetail()} />)

    expect(screen.getByText("Přihlašování")).toBeInTheDocument()
    expect(screen.queryByText("Cena")).not.toBeInTheDocument()
  })
})
