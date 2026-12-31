import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { MyGroup } from "@/features/groups/api/groupSchemas"
import { useMyGroups } from "@/features/groups/hooks/useMyGroups"

import { RunningGroups } from "./RunningGroups"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const aGroup = (
  id: string,
  name: string,
  membership: MyGroup["membership"],
  type: MyGroup["type"] = "public",
  pendingRequests: number | null = null,
): MyGroup => ({
  id,
  name,
  type,
  activity: {
    id: "a",
    slug: "a",
    name: "Běh",
    category: { id: "c", slug: "c", name: "Pohyb a tanec", icon: "route" },
  },
  locality: { id: "l", slug: "praha-7", name: "Praha 7" },
  memberCount: 6,
  membership,
  pendingRequests,
})

// Figma A-07m: Petra waits in Deskovky, is a member of Běžci and runs Volejbal
const petra = [
  aGroup("g-deskovky", "Deskovky Vinohrady", { role: "member", status: "pending" }, "closed"),
  aGroup("g-bezci", "Běžci ze Stromovky", { role: "member", status: "active" }),
  aGroup(
    "g-volejbal",
    "Volejbal Praha 7 – po práci",
    { role: "admin", status: "active" },
    "public",
    1,
  ),
]

const respond = (body: unknown) => api.get.mockReturnValue({ json: () => Promise.resolve(body) })

const withQueryClient = (ui: ReactElement) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {ui}
  </QueryClientProvider>
)

// the page loads the groups once and hands them to the chips
function Running() {
  return <RunningGroups groups={useMyGroups("u-petra")} />
}
const renderRunning = () => renderWithRouter(withQueryClient(<Running />))

beforeEach(() => api.get.mockReset())

describe("RunningGroups – Moje › Skupiny › Spravuju (Figma C-05, #304)", () => {
  it("what waits stands on top and leads to the management, as the card below does", async () => {
    respond(petra)
    await renderRunning()

    const attention = await screen.findByRole("region", { name: "Vyžaduje pozornost" })
    expect(
      within(attention).getByRole("link", {
        name: "Volejbal Praha 7 – po práci, 1 žádost o členství čeká",
      }),
    ).toHaveAttribute("href", "/skupiny/g-volejbal/sprava")

    const running = screen.getByRole("region", { name: "Spravuju (1)" })
    expect(within(running).getByText("Běh · Praha 7 · 1 žádost čeká")).toBeInTheDocument()
    expect(within(running).getByRole("link", { name: /Volejbal Praha 7/ })).toHaveAttribute(
      "href",
      "/skupiny/g-volejbal/sprava",
    )
    expect(screen.queryByText("Běžci ze Stromovky")).not.toBeInTheDocument()
  })

  it("nothing on top when nothing waits; the card shows its members", async () => {
    respond([{ ...petra[2]!, pendingRequests: 0 }])
    await renderRunning()

    expect(await screen.findByText("Běh · Praha 7 · 6 členů")).toBeInTheDocument()
    expect(screen.queryByText("Vyžaduje pozornost")).not.toBeInTheDocument()
  })

  it("empty: one sentence; „Založit skupinu“ is the page's", async () => {
    respond([petra[1]])
    await renderRunning()

    expect(await screen.findByText("Zatím nespravuješ žádnou skupinu")).toBeInTheDocument()
    expect(screen.getByText("Založ ji a parta se bude potkávat pravidelně.")).toBeInTheDocument()
  })
})
