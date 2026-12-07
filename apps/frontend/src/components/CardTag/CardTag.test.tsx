import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { CardTag, type CardTagKind } from "./CardTag"

describe("CardTag", () => {
  it.each<[CardTagKind, string]>([
    ["organizer", "Pořádám"],
    ["approved", "Jdu"],
    ["awaiting", "Čekám na schválení"],
    ["admin", "Spravuješ"],
    ["member", "Jsi členem"],
    ["members-only", "Jen pro členy"],
    ["promoted", "Topováno"],
    // promoted to the viewer (#104): the same quiet outline, never an advert
    ["recommended", "Propagováno"],
  ])("%s reads „%s“", (kind, text) => {
    render(<CardTag kind={kind} />)

    // an outline, never a fill: it isn't the occupancy badge
    const tag = screen.getByText(text)
    expect(tag).toHaveClass("border", "border-control-border", "rounded-full")
    expect(tag.className).not.toMatch(/\bbg-/)
    expect(tag.querySelector("svg")).toHaveAttribute("aria-hidden")
  })
})
