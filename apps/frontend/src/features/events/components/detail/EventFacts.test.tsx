import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { expectValidDescriptionList } from "@/test/expectValidDescriptionList"

import { anEventDetail } from "@/features/events/test/anEvent"

import { EventFacts } from "./EventFacts"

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

describe("EventFacts: what the organizer paid for", () => {
  it("until when the event is promoted and topped, after the other facts", () => {
    render(
      <EventFacts
        event={anEventDetail({
          recommendedUntil: new Date("2026-10-23T16:30:00.000Z"),
          promotedUntil: new Date("2026-10-25T09:00:00.000Z"),
        })}
      />,
    )

    expect(fact("Promování")).toHaveTextContent("Do pátku 23. 10., 18:30")
    expect(fact("Topování")).toHaveTextContent("Do neděle 25. 10., 10:00")
    const labels = [...screen.getByText("Kdy").closest("dl")!.querySelectorAll("dt")].map(
      (dt) => dt.textContent,
    )
    expect(labels).toEqual(["Kdy", "Kde", "Přihlašování", "Promování", "Topování"])
    expectValidDescriptionList(screen.getByText("Kdy").closest("dl")!)
  })

  it("nothing running, or not the organizer: no row", () => {
    render(<EventFacts event={anEventDetail({ promotedUntil: null, isPromoted: true })} />)

    expect(screen.queryByText("Promování")).not.toBeInTheDocument()
    expect(screen.queryByText("Topování")).not.toBeInTheDocument()
  })
})
