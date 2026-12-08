import { screen, waitFor } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { RootErrorBoundary } from "@/components/Error/RootErrorBoundary"
import { InsideMainContext } from "@/lib/mainLandmark"
import { renderWithRouter } from "@/test/renderWithRouter"

describe("RootErrorBoundary", () => {
  it("keeps the technical message away from the user and offers a reload and the home page", async () => {
    await renderWithRouter(
      <RootErrorBoundary error={new Error("Cannot read properties of undefined (reading 'x')")} />,
    )

    expect(screen.getByRole("heading", { name: "Něco se pokazilo" })).toBeInTheDocument()
    expect(screen.queryByText(/Cannot read properties/)).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Načíst znovu" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Na úvod" })).toHaveAttribute("href", "/")
  })

  it("names itself in the tab and is the page's main, unless a layout already has one (QA-A189)", async () => {
    await renderWithRouter(<RootErrorBoundary error={new Error("x")} />)
    expect(screen.getByRole("main")).toBeInTheDocument()
    await waitFor(() => expect(document.title).toMatch(/^Něco se pokazilo/))
  })

  it("inside the signed-in layout's main it doesn't nest a second one (QA-A189)", async () => {
    await renderWithRouter(
      <main>
        <InsideMainContext.Provider value>
          <RootErrorBoundary error={new Error("x")} />
        </InsideMainContext.Provider>
      </main>,
    )
    expect(screen.getAllByRole("main")).toHaveLength(1)
  })
})
