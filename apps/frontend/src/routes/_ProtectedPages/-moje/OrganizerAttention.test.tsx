import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { aMyEvent } from "@/features/events/test/anEvent"

import { OrganizerAttention } from "./OrganizerAttention"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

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
      ["Běh – zítra v 18:00, do minima chybí 2", "/akce/e2#sprava"],
      ["Volejbal – 1 žádost o členství čeká", "/skupiny/g1/sprava"],
    ])
  })

  it("an event short of people soon is an offer card: share it, or top it on its detail (N26)", async () => {
    api.get.mockReturnValue({
      json: () =>
        Promise.resolve({
          prices: { plus: 99, topping: 49, promotion: 199 },
          plusToppingsPerMonth: 3,
          plusPromotionsPerMonth: 1,
          promotionDays: 3,
          promotionRadiusKm: 25,
          promotionAudienceCap: 200,
          toppingDays: 3,
          friendRequestsPerDay: { free: 20, plus: 50 },
        }),
    })
    const event = aMyEvent({
      id: "e2",
      title: "Volejbal na Letné",
      approvedCount: 2,
      missingToMin: 2,
      startsAt: new Date(Date.now() + 26 * 60 * 60 * 1000),
    })
    await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <OrganizerAttention
          rows={[]}
          toShare={[event]}
          viewerId={event.organizer.id}
          isPremiumEnabled
        />
      </QueryClientProvider>,
    )

    const offer = screen.getByRole("region", { name: /^Volejbal na Letné: do minima chybí 2, / })
    expect(
      await within(offer).findByText(
        "Pošli odkaz kamarádům. Topování ji navíc na 3 dny dá první v seznamu akcí ve své lokalitě a na úvodní stránce.",
      ),
    ).toBeInTheDocument()
    expect(within(offer).getByRole("button", { name: "Sdílet odkaz" })).toBeInTheDocument()
    expect(within(offer).getByRole("link", { name: "Topovat akci" })).toHaveAttribute(
      "href",
      "/akce/e2?topovat=1",
    )
    // no banner without rows
    expect(screen.queryByRole("region", { name: "Vyžaduje pozornost" })).not.toBeInTheDocument()
  })

  it("a group's other admin, or the paid plan off: only sharing, no topping (as EventTopping)", async () => {
    const event = aMyEvent({ id: "e3", title: "Florbal", approvedCount: 2, missingToMin: 2 })
    await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <OrganizerAttention
          rows={[]}
          toShare={[event]}
          viewerId="another-admin"
          isPremiumEnabled
        />
      </QueryClientProvider>,
    )

    const offer = screen.getByRole("region", { name: /^Florbal:/ })
    expect(within(offer).getByText("Pošli odkaz kamarádům.")).toBeInTheDocument()
    expect(within(offer).queryByRole("link", { name: "Topovat akci" })).not.toBeInTheDocument()
  })

  it("renders nothing when nothing needs the organizer", async () => {
    await renderWithRouter(<OrganizerAttention rows={[]} />)

    expect(screen.queryByRole("region")).not.toBeInTheDocument()
  })
})
