import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { api } from "@/lib/api-client"
import { renderWithRouter } from "@/test/renderWithRouter"

import type { Group } from "@/features/groups/api/groupSchemas"
import { similarGroupsQueryOptions } from "@/features/groups/api/groupsQueryOptions"
import { SimilarGroups } from "@/features/groups/components/SimilarGroups"

vi.mock("@/lib/api-client", () => ({ api: { get: vi.fn() } }))

const aGroup = (id: string, name: string): Group => ({
  id,
  name,
  type: "public",
  activity: {
    id: "a-volejbal",
    slug: "volejbal",
    name: "Volejbal",
    category: { id: "c-sport", slug: "sport", name: "Sport", icon: "ball" },
  },
  locality: { id: "l-praha-7", slug: "praha-7", name: "Praha 7" },
  memberCount: 8,
})

const render = async (groups: Group[] | "error") => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  if (groups === "error") {
    vi.mocked(api.get).mockReturnValue({
      json: () => Promise.reject(new Error("500")),
    } as never)
  } else {
    queryClient.setQueryData(similarGroupsQueryOptions("g1", "u1").queryKey, groups)
  }
  await renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <SimilarGroups
        groupId="g1"
        viewerId="u1"
      />
    </QueryClientProvider>,
  )
  return queryClient
}

// #361
describe("SimilarGroups", () => {
  it("lists the groups as the list's cards, each opening its own page", async () => {
    await render([aGroup("g2", "Volejbal Holešovice"), aGroup("g3", "Plážový volejbal")])

    const section = screen.getByRole("region", { name: "Podobné skupiny" })
    expect(within(section).getAllByRole("listitem")).toHaveLength(2)
    expect(within(section).getByRole("link", { name: /Volejbal Holešovice/ })).toHaveAttribute(
      "href",
      "/skupiny/g2",
    )
    expect(
      within(section).getByRole("heading", { level: 3, name: /Plážový volejbal/ }),
    ).toBeVisible()
  })

  it("draws nothing when there is no other group", async () => {
    await render([])

    expect(screen.queryByText("Podobné skupiny")).not.toBeInTheDocument()
  })

  it("draws no error either: the section is an extra", async () => {
    const queryClient = await render("error")
    // the request has failed by now: without this the check would run before it could show anything
    await waitFor(() =>
      expect(
        queryClient.getQueryState(similarGroupsQueryOptions("g1", "u1").queryKey)?.status,
      ).toBe("error"),
    )

    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.queryByText("Podobné skupiny")).not.toBeInTheDocument()
  })
})
