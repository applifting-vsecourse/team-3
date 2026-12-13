import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { HTTPError } from "@/lib/api-client"

import { CatalogState } from "./CatalogState"

const httpError = (status: number) =>
  new HTTPError(
    new Response(null, { status }),
    new Request("http://localhost:4050/api/groups/g1"),
    {} as never,
  )

const renderState = (error: Error) => {
  const refetch = vi.fn()
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <CatalogState
          queries={[
            { error: null, refetch },
            { error, refetch },
          ]}
        />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })
  render(<RouterProvider router={router} />)
  return { refetch }
}

describe("CatalogState", () => {
  it("a group that isn't there: no retry, the way to the groups (QA-A106, QA-A187)", async () => {
    renderState(httpError(404))

    expect(await screen.findByText("Skupina není dostupná")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Prohlédnout skupiny" })).toHaveAttribute(
      "href",
      "/skupiny",
    )
    expect(screen.queryByRole("button", { name: "Zkusit znovu" })).not.toBeInTheDocument()
  })

  it("any other failure: try again", async () => {
    renderState(httpError(502))

    expect(await screen.findByText("Formulář se nepodařilo načíst")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Zkusit znovu" })).toBeInTheDocument()
  })
})
