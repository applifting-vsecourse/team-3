import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { isPremiumEnabled } from "@/config/env"
import { renderWithRouter } from "@/test/renderWithRouter"

import { DailyLimitReached } from "@/features/partners/components/DailyLimitReached"

describe("DailyLimitReached (#473)", () => {
  it("the paid plan is off unless VITE_PREMIUM_ENABLED is true", () => {
    expect(isPremiumEnabled).toBe(false)
  })

  it("without the paid plan: when it comes back, and no word of plans", () => {
    render(
      <DailyLimitReached
        id="limit"
        plan="free"
      />,
    )

    expect(screen.getByText(/^Na dnešek máš přidáno dost/)).toHaveTextContent(
      "Na dnešek máš přidáno dost. Další lidi můžeš přidat zítra od 0:00.",
    )
    expect(screen.queryByText(/tarif|Plus/i)).not.toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it("with the paid plan: the higher limit and a quiet link to the plans", async () => {
    await renderWithRouter(
      <DailyLimitReached
        id="limit"
        plan="free"
        isPremiumEnabled
      />,
    )

    expect(document.getElementById("limit")).toHaveTextContent(
      "Na dnešek máš přidáno dost. Další lidi můžeš přidat zítra od 0:00. S tarifem Plus jich přidáš až 50 denně.",
    )
    const link = screen.getByRole("link", { name: "Zobrazit tarify" })
    expect(link).toHaveAttribute("href", "/tarify")
    expect(link).toHaveAttribute("data-variant", "link")
  })

  it("Free with the paid plan: the free adds of the day are used up, and Plus adds more (#354)", async () => {
    await renderWithRouter(
      <DailyLimitReached
        id="limit"
        plan="free"
        perDay={3}
        isPremiumEnabled
      />,
    )

    expect(document.getElementById("limit")).toHaveTextContent(
      "Dnešní 3 přidání zdarma máš za sebou. Tady můžeš zase přidávat zítra od 0:00. S tarifem Plus jich přidáš až 50 denně.",
    )
    expect(screen.getByRole("link", { name: "Zobrazit tarify" })).toHaveAttribute("href", "/tarify")
  })

  it("who already has Plus: no upsell, only when it comes back", () => {
    render(
      <DailyLimitReached
        id="limit"
        plan="plus"
        isPremiumEnabled
      />,
    )

    expect(document.getElementById("limit")).toHaveTextContent(
      "Na dnešek máš přidáno dost. Další lidi můžeš přidat zítra od 0:00.",
    )
    expect(screen.queryByText(/tarif|Plus/i)).not.toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it("with the route's HobbyHub Plus dialog: its trigger in place of the link (PO 7. 12.)", () => {
    render(
      <DailyLimitReached
        id="limit"
        plan="free"
        perDay={3}
        isPremiumEnabled
        upsell={<button type="button">Zobrazit tarify</button>}
      />,
    )

    expect(screen.getByRole("button", { name: "Zobrazit tarify" })).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it("Plus already: no upsell, not even the dialog", () => {
    render(
      <DailyLimitReached
        id="limit"
        plan="plus"
        isPremiumEnabled
        upsell={<button type="button">Zobrazit tarify</button>}
      />,
    )

    expect(screen.queryByRole("button", { name: "Zobrazit tarify" })).not.toBeInTheDocument()
  })
})
