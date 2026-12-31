import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { OrganizerAttention } from "./OrganizerAttention"

describe("OrganizerAttention (PO-12, #536)", () => {
  it("lists every reason as one link: the event's detail, the group's management", async () => {
    await renderWithRouter(
      <OrganizerAttention
        rows={[
          {
            kind: "event",
            id: "e1",
            title: "Deskovky",
            reason: "2 žádosti čekají",
            anchor: "zadosti",
          },
          {
            kind: "event",
            id: "e2",
            title: "Běh",
            reason: "zítra v 18:00, do minima chybí 2",
          },
          { kind: "group", id: "g1", title: "Volejbal", reason: "1 žádost o členství čeká" },
        ]}
      />,
    )

    const block = screen.getByRole("region", { name: "Vyžaduje pozornost" })
    const links = within(block).getAllByRole("link")
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Deskovky – 2 žádosti čekají", "/akce/e1#zadosti"],
      ["Běh – zítra v 18:00, do minima chybí 2", "/akce/e2"],
      ["Volejbal – 1 žádost o členství čeká", "/skupiny/g1/sprava"],
    ])
  })

  it("the tip about promoting is under the rows, and has no button", async () => {
    await renderWithRouter(
      <OrganizerAttention
        rows={[{ kind: "event", id: "e1", title: "Běh", reason: "2 žádosti čekají" }]}
        hasPromotionTip
      />,
    )

    const block = screen.getByRole("region", { name: "Vyžaduje pozornost" })
    const tip = screen.getByText("Chybí ti na akci lidé?")
    expect(block.compareDocumentPosition(tip)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    // the dark strip of what is paid for, and nothing in it to click
    const strip = tip.closest("[data-slot=promotion-tip]")
    expect(strip).toHaveClass("on-plus")
    expect(strip?.querySelector("a, button, [role=button], [tabindex]")).toBeNull()
    expect(
      screen.getByText(
        "Placené promování ji ukáže lidem v okolí, které její aktivita baví. Zapneš ho v detailu akce.",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(screen.getAllByRole("link")).toHaveLength(1)
  })

  it("the tip stands alone when nothing needs the organizer", async () => {
    await renderWithRouter(
      <OrganizerAttention
        rows={[]}
        hasPromotionTip
      />,
    )

    expect(screen.getByText("Chybí ti na akci lidé?")).toBeInTheDocument()
    expect(screen.queryByRole("region")).not.toBeInTheDocument()
  })

  it("renders nothing when nothing needs the organizer", async () => {
    await renderWithRouter(<OrganizerAttention rows={[]} />)

    expect(screen.queryByRole("region")).not.toBeInTheDocument()
  })
})
