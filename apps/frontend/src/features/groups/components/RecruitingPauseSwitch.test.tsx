import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { RecruitingPauseSwitch } from "@/features/groups/components/RecruitingPauseSwitch"

const { api } = vi.hoisted(() => ({ api: { patch: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const group: GroupDetail = {
  id: "g-florbal",
  name: "Florbal Praha 9",
  type: "closed",
  activity: {
    id: "a-florbal",
    slug: "florbal",
    name: "Florbal",
    category: { id: "c-tymove-sporty", slug: "tymove-sporty", name: "Týmové sporty", icon: "ball" },
  },
  locality: { id: "l-praha-9", slug: "praha-9", name: "Praha 9" },
  memberCount: 5,
  description: null,
  status: "active",
  admins: [],
  viewerMembership: { role: "admin", status: "active" },
  recruitingPaused: false,
}

const renderSwitch = (overrides: Partial<GroupDetail> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RecruitingPauseSwitch group={{ ...group, ...overrides }} />
    </QueryClientProvider>,
  )

const theSwitch = () => screen.getByRole("switch", { name: "Nenabíráme nové členy" })

beforeEach(() => {
  api.patch.mockReset()
})

describe("RecruitingPauseSwitch (#606)", () => {
  it("shows the saved state", () => {
    renderSwitch({ recruitingPaused: true })
    expect(theSwitch()).toBeChecked()
  })

  it("saves just the pause at once", async () => {
    api.patch.mockReturnValue({
      json: () => Promise.resolve({ ...group, recruitingPaused: true }),
    })
    renderSwitch()
    expect(theSwitch()).not.toBeChecked()

    await userEvent.click(theSwitch())

    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith("groups/g-florbal", {
        json: { recruitingPaused: true },
      }),
    )
  })

  it("a failure says so and keeps the saved state", async () => {
    api.patch.mockReturnValue({ json: () => Promise.reject(new Error("Nepovedlo se.")) })
    renderSwitch()

    await userEvent.click(theSwitch())

    expect(await screen.findByRole("alert")).toHaveTextContent("Nepovedlo se.")
    expect(theSwitch()).not.toBeChecked()
  })
})
