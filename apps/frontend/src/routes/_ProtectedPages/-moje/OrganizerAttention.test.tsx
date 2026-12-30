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

  it("an event short of people soon is an offer card: share it, or promote it on its detail (N26, review #599)", async () => {
    api.get.mockReturnValue({
      json: () =>
        Promise.resolve({
          prices: { plus: 99, plus_year: 990, topping: 49, promotion: 199 },
          plusToppingsPerMonth: 3,
          plusPromotionsPerMonth: 1,
          promotionDays: 3,
          promotionRadiusKm: 25,
          promotionAudienceCap: 200,
          toppingDays: 3,
          friendRequestsPerDay: { free: 20, plus: 50 },
          starterToppings: 3,
          starterPromotions: 1,
          starterMembersOnlyEvents: 3,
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
        "Pošli odkaz kamarádům. Ukážeme ji se štítkem „Promováno“ lidem, kteří mají její aktivitu v zájmech a bydlí do 25 km, a jednou jim o ní dáme vědět.",
      ),
    ).toBeInTheDocument()
    expect(within(offer).getByRole("button", { name: "Sdílet odkaz" })).toBeInTheDocument()
    // short of people: the detail's dialog on promoting, as the detail itself does (review #579)
    expect(within(offer).getByRole("link", { name: "Promovat akci" })).toHaveAttribute(
      "href",
      "/akce/e2?propagovat=1",
    )
    // no banner without rows
    expect(screen.queryByRole("region", { name: "Vyžaduje pozornost" })).not.toBeInTheDocument()
  })

  it.each([
    ["only through its link", { isPrivate: true }],
    ["members-only", { membersOnly: true }],
  ])("an event %s: only sharing, no promotion it couldn't get (review #599)", async (_, kind) => {
    const event = aMyEvent({ id: "e4", title: "Šachy", approvedCount: 2, missingToMin: 2, ...kind })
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

    const offer = screen.getByRole("region", { name: /^Šachy:/ })
    expect(within(offer).getByText("Pošli odkaz kamarádům.")).toBeInTheDocument()
    expect(within(offer).queryByRole("link", { name: "Promovat akci" })).not.toBeInTheDocument()
  })

  it("a group's other admin, or the paid plan off: only sharing, no promotion (as EventTopping)", async () => {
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
    expect(within(offer).queryByRole("link", { name: "Promovat akci" })).not.toBeInTheDocument()
  })

  it("renders nothing when nothing needs the organizer", async () => {
    await renderWithRouter(<OrganizerAttention rows={[]} />)

    expect(screen.queryByRole("region")).not.toBeInTheDocument()
  })
})
