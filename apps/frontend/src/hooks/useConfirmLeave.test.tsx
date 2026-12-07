import { createBrowserHistory, Link } from "@tanstack/react-router"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it } from "vitest"

import { ConfirmLeaveDialog } from "@/components/ConfirmLeaveDialog/ConfirmLeaveDialog"
import { useConfirmLeave } from "@/hooks/useConfirmLeave"
import { renderWithRouter } from "@/test/renderWithRouter"

/** A form with unsaved changes or none, and links away and within the page. */
function Form({ isUnsaved }: { isUnsaved: boolean }) {
  const guard = useConfirmLeave(isUnsaved)
  return (
    <>
      <Link to="/podminky">Podmínky</Link>
      <Link
        to="/akce/$eventId/hodnoceni-ucastniku"
        params={{ eventId: "e1" }}
        hash="dole"
      >
        Dolů na stránce
      </Link>
      <ConfirmLeaveDialog
        guard={guard}
        description="Neuložené změny se ztratí."
      />
    </>
  )
}

const question = () => screen.queryByRole("dialog", { name: "Odejít bez uložení?" })

describe("useConfirmLeave (#332)", () => {
  afterEach(() => window.history.replaceState(null, "", "/"))

  it("unsaved changes: a link waits for the question; „Zůstat“ stays", async () => {
    const user = userEvent.setup()
    const { router } = await renderWithRouter(<Form isUnsaved />, {
      url: "/akce/e1/hodnoceni-ucastniku",
    })

    await user.click(screen.getByRole("link", { name: "Podmínky" }))

    expect(await screen.findByRole("dialog", { name: "Odejít bez uložení?" })).toHaveTextContent(
      "Neuložené změny se ztratí.",
    )
    // the safe answer has the focus: Enter or a stray tap keeps the changes
    expect(screen.getByRole("button", { name: "Zůstat" })).toHaveFocus()
    await user.click(screen.getByRole("button", { name: "Zůstat" }))

    await waitFor(() => expect(question()).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe("/akce/e1/hodnoceni-ucastniku")
  })

  it("„Odejít“ goes where the user was heading", async () => {
    const user = userEvent.setup()
    const { router } = await renderWithRouter(<Form isUnsaved />, {
      url: "/akce/e1/hodnoceni-ucastniku",
    })

    await user.click(screen.getByRole("link", { name: "Podmínky" }))
    await user.click(await screen.findByRole("button", { name: "Odejít" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/podminky"))
  })

  it("Esc is „Zůstat“ too", async () => {
    const user = userEvent.setup()
    const { router } = await renderWithRouter(<Form isUnsaved />, {
      url: "/akce/e1/hodnoceni-ucastniku",
    })

    await user.click(screen.getByRole("link", { name: "Podmínky" }))
    await screen.findByRole("dialog", { name: "Odejít bez uložení?" })
    await user.keyboard("{Escape}")

    await waitFor(() => expect(question()).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe("/akce/e1/hodnoceni-ucastniku")
  })

  it("the browser's back asks too", async () => {
    window.history.replaceState(null, "", "/akce/e1")
    const history = createBrowserHistory()
    history.push("/akce/e1/hodnoceni-ucastniku")
    const { router } = await renderWithRouter(<Form isUnsaved />, { history })

    window.history.back()

    expect(await screen.findByRole("dialog", { name: "Odejít bez uložení?" })).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.pathname).toBe("/akce/e1/hodnoceni-ucastniku"))
  })

  it("without unsaved changes nothing is asked", async () => {
    const user = userEvent.setup()
    const { router } = await renderWithRouter(<Form isUnsaved={false} />, {
      url: "/akce/e1/hodnoceni-ucastniku",
    })

    await user.click(screen.getByRole("link", { name: "Podmínky" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/podminky"))
    expect(question()).not.toBeInTheDocument()
  })

  it("the same page, only another hash, isn't leaving it", async () => {
    const user = userEvent.setup()
    const { router } = await renderWithRouter(<Form isUnsaved />, {
      url: "/akce/e1/hodnoceni-ucastniku",
    })

    await user.click(screen.getByRole("link", { name: "Dolů na stránce" }))

    await waitFor(() => expect(router.state.location.hash).toBe("dole"))
    expect(question()).not.toBeInTheDocument()
  })

  it("closing or reloading the tab gets the browser's question, only with unsaved changes", async () => {
    const unload = () => {
      const event = new Event("beforeunload", { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    window.history.replaceState(null, "", "/akce/e1/hodnoceni-ucastniku")
    const { rerender } = await renderWithRouter(<Form isUnsaved />, {
      history: createBrowserHistory(),
    })
    expect(unload()).toBe(true)

    rerender(<Form isUnsaved={false} />)
    await waitFor(() => expect(unload()).toBe(false))
  })
})
