import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { OrganizerAttention } from "./OrganizerAttention"

describe("OrganizerAttention (PO-12, #536)", () => {
  it("lists every reason as one link: the event's detail at its anchor, the group's management", async () => {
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
            hint: "Pošli odkaz partě.",
            anchor: "sprava",
          },
          { kind: "group", id: "g1", title: "Volejbal", reason: "1 žádost o členství čeká" },
        ]}
      />,
    )

    const block = screen.getByRole("region", { name: "Vyžaduje pozornost" })
    const links = within(block).getAllByRole("link")
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Deskovky – 2 žádosti čekají", "/akce/e1#zadosti"],
      ["Běh – zítra v 18:00, do minima chybí 2. Pošli odkaz partě.", "/akce/e2#sprava"],
      ["Volejbal – 1 žádost o členství čeká", "/skupiny/g1/sprava"],
    ])
  })

  it("renders nothing when nothing needs the organizer", async () => {
    await renderWithRouter(<OrganizerAttention rows={[]} />)

    expect(screen.queryByRole("region")).not.toBeInTheDocument()
  })
})
