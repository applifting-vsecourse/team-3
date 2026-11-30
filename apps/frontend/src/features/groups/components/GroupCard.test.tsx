import type { ReactNode } from "react"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { Group } from "@/features/groups/api/groupSchemas"
import { GroupCard } from "@/features/groups/components/GroupCard"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="/skupiny/g1">{children}</a>,
}))

const aGroup = (overrides: Partial<Group> = {}): Group => ({
  id: "g1",
  name: "Brněnští volejbalisté",
  type: "public",
  activity: {
    id: "a-volejbal",
    slug: "volejbal",
    name: "Volejbal",
    category: { id: "c-sport", slug: "sport", name: "Sport", icon: "ball" },
  },
  locality: { id: "l-brno", slug: "brno", name: "Brno" },
  memberCount: 8,
  ...overrides,
})

// QA-05: the viewer's own relation instead of a call to do what they already did
describe("GroupCard", () => {
  it.each([undefined, null])("signed out or not a member (%s): the type with the way in", (m) => {
    const { container } = render(<GroupCard group={aGroup({ viewerMembership: m })} />)

    expect(screen.getByText("Veřejná – přidáš se rovnou")).toBeInTheDocument()
    expect(container.querySelector("[data-slot=card-tag]")).toBeNull()
    expect(screen.queryByText("Čeká na schválení")).toBeNull()
  })

  it.each([
    ["member", "Jsi členem"],
    ["admin", "Spravuješ"],
  ] as const)("an active %s: „%s“ and just the type", (role, text) => {
    render(<GroupCard group={aGroup({ viewerMembership: { role, status: "active" } })} />)

    expect(screen.getByText(text)).toHaveAttribute("data-slot", "card-tag")
    expect(screen.getByText("Veřejná")).toBeInTheDocument()
    expect(screen.queryByText(/přidáš se rovnou/)).toBeNull()
  })

  it("a waiting request: „Čeká na schválení“ and the type, no request offered", () => {
    render(
      <GroupCard
        group={aGroup({
          type: "closed",
          viewerMembership: { role: "member", status: "pending" },
        })}
      />,
    )

    expect(screen.getByText("Čeká na schválení")).toBeInTheDocument()
    expect(screen.getByText("Neveřejná")).toBeInTheDocument()
    expect(screen.queryByText(/žádost o členství/)).toBeNull()
  })

  it("blocked: nothing personal", () => {
    const { container } = render(
      <GroupCard group={aGroup({ viewerMembership: { role: "member", status: "blocked" } })} />,
    )

    expect(container.querySelector("[data-slot=card-tag]")).toBeNull()
  })

  it("Moje passes its own type line and the request flag", () => {
    render(
      <GroupCard
        group={aGroup()}
        typeLabel="Neveřejná"
        isRequestPending
      />,
    )

    expect(screen.getByText("Čeká na schválení")).toBeInTheDocument()
    expect(screen.getByText("Neveřejná")).toBeInTheDocument()
  })
})
