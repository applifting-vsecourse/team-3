import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { BottomNav } from "@/components/BottomNav/BottomNav"
import { DialogContent, DialogTitle } from "@/components/ui/dialog"
import { renderWithRouter } from "@/test/renderWithRouter"

import { FormDialog } from "./FormDialog"

const renderForm = async ({ hasUnsavedText = false, isSending = false } = {}) => {
  const onOpenChange = vi.fn()
  const { router } = await renderWithRouter(
    <FormDialog
      isOpen
      onOpenChange={onOpenChange}
      hasUnsavedText={hasUnsavedText}
      isSending={isSending}
    >
      <DialogContent
        shape="panel"
        aria-describedby={undefined}
      >
        <DialogTitle>Napsat účastníkům</DialogTitle>
        <input aria-label="Předmět" />
      </DialogContent>
    </FormDialog>,
  )
  return { onOpenChange, router }
}
const question = () => screen.queryByRole("dialog", { name: "Odejít bez uložení?" })

describe("FormDialog", () => {
  it("closes at once when nothing is typed in", async () => {
    const { onOpenChange } = await renderForm()

    await userEvent.keyboard("{Escape}")

    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(question()).toBeNull()
  })

  it("asks first with something typed in, „Zůstat“ keeps it", async () => {
    const { onOpenChange } = await renderForm({ hasUnsavedText: true })

    await userEvent.keyboard("{Escape}")
    expect(question()).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Zůstat" }))

    expect(question()).toBeNull()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("„Zůstat“ puts the focus back into the field, though a tap beside the window took it away", async () => {
    await renderForm({ hasUnsavedText: true })
    const field = screen.getByLabelText("Předmět")
    act(() => field.focus())
    act(() => field.blur())

    await userEvent.keyboard("{Escape}")
    await userEvent.click(screen.getByRole("button", { name: "Zůstat" }))

    await waitFor(() => expect(field).toHaveFocus())
  })

  it("„Zůstat“ puts the focus back into the field after the cross as well", async () => {
    await renderForm({ hasUnsavedText: true })
    const field = screen.getByLabelText("Předmět")
    await userEvent.click(field)

    await userEvent.click(screen.getByRole("button", { name: "Zavřít" }))
    await userEvent.click(screen.getByRole("button", { name: "Zůstat" }))

    await waitFor(() => expect(field).toHaveFocus())
  })

  it("closes after „Odejít“", async () => {
    const { onOpenChange } = await renderForm({ hasUnsavedText: true })

    await userEvent.click(screen.getByRole("button", { name: "Zavřít" }))
    await userEvent.click(screen.getByRole("button", { name: "Odejít" }))

    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("asks once when a tap on the bottom navigation also leaves the page", async () => {
    const { onOpenChange, router } = await renderForm({ hasUnsavedText: true })

    await userEvent.keyboard("{Escape}")
    act(() => router.history.push("/skupiny"))
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Odejít" })).toHaveLength(1))
    await userEvent.click(screen.getByRole("button", { name: "Odejít" }))

    expect(onOpenChange).toHaveBeenCalledWith(false)
    await waitFor(() => expect(router.state.location.pathname).toBe("/skupiny"))
  })

  it("the bottom navigation stays usable under the window, and leaving by it asks first", async () => {
    const { router } = await renderWithRouter(
      <>
        <FormDialog
          isOpen
          onOpenChange={vi.fn()}
          hasUnsavedText
          isSending={false}
        >
          <DialogContent
            shape="panel"
            aria-describedby={undefined}
          >
            <DialogTitle>Napsat účastníkům</DialogTitle>
          </DialogContent>
        </FormDialog>
        {/* the tests load no Tailwind, and an open window turns off taps on the whole body */}
        <style>{".pointer-events-auto { pointer-events: auto }"}</style>
        <BottomNav
          isSignedIn
          isSessionPending={false}
        />
      </>,
    )

    // the page under an open window is hidden from a screen reader, a tap still reaches it
    await userEvent.click(screen.getByRole("link", { name: "Skupiny", hidden: true }))
    expect(router.state.location.pathname).not.toBe("/skupiny")
    await userEvent.click(await screen.findByRole("button", { name: "Odejít" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/skupiny"))
  })

  it("doesn't close while it is being sent", async () => {
    const { onOpenChange } = await renderForm({ hasUnsavedText: true, isSending: true })

    await userEvent.keyboard("{Escape}")

    expect(onOpenChange).not.toHaveBeenCalled()
    expect(question()).toBeNull()
  })
})
