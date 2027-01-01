import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { stubResizableWindow } from "@/test/stubResizableWindow"

import { useIsDesktopLayout } from "./useIsDesktopLayout"

function Page() {
  const Layout = useIsDesktopLayout() ? "main" : "section"
  return (
    <Layout data-testid="layout">
      <Dialog>
        <DialogTrigger>Napsat</DialogTrigger>
        <DialogContent
          shape="panel"
          aria-describedby={undefined}
        >
          <DialogTitle>Zpráva</DialogTitle>
          <input aria-label="Předmět" />
        </DialogContent>
      </Dialog>
    </Layout>
  )
}
const layout = () => screen.getByTestId("layout").tagName

describe("useIsDesktopLayout", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("follows the width when no window is open", () => {
    const resizeTo = stubResizableWindow(true)
    render(<Page />)

    resizeTo(false)

    expect(layout()).toBe("SECTION")
  })

  it("an open window outlives turning a tablet with what was typed; the page follows after it", async () => {
    const resizeTo = stubResizableWindow(true)
    render(<Page />)
    await userEvent.click(screen.getByRole("button", { name: "Napsat" }))
    await userEvent.type(screen.getByLabelText("Předmět"), "Změna")

    resizeTo(false)

    expect(screen.getByLabelText("Předmět")).toHaveValue("Změna")
    expect(layout()).toBe("MAIN")

    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(layout()).toBe("SECTION"))
  })
})
