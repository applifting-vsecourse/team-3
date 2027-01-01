import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { ReasonDialog } from "./ReasonDialog"

// with the real question and router: the other tests of these windows leave them out
const show = (onSubmit: (reason: string) => Promise<unknown>) =>
  renderWithRouter(
    <ReasonDialog
      trigger={{ label: "Zamítnout vybrané", icon: null }}
      title="Zamítnout nahlášení?"
      description="Nahlášení se uzavřou."
      label="Důvod"
      placeholder="např. Neporušuje pravidla."
      submit={{ label: "Zamítnout", variant: "default" }}
      isPending={false}
      onSubmit={onSubmit}
    />,
  )
const open = () => userEvent.click(screen.getByRole("button", { name: "Zamítnout vybrané" }))
const question = () => screen.queryByRole("dialog", { name: "Odejít bez uložení?" })

describe("ReasonDialog", () => {
  it("asks before a typed reason is lost, „Zpět“ included", async () => {
    await show(vi.fn())
    await open()
    await userEvent.type(screen.getByLabelText("Důvod"), "Rozepsáno")

    await userEvent.click(screen.getByRole("button", { name: "Zpět" }))

    expect(question()).toBeInTheDocument()
  })

  it("after sending, the next opening starts empty and closes without asking", async () => {
    await show(() => Promise.resolve())
    await open()
    await userEvent.type(screen.getByLabelText("Důvod"), "Nic neporušuje")
    await userEvent.click(screen.getByRole("button", { name: "Zamítnout" }))
    await waitFor(() => expect(screen.queryByLabelText("Důvod")).toBeNull())

    await open()
    expect(screen.getByLabelText("Důvod")).toHaveValue("")
    await userEvent.keyboard("{Escape}")

    expect(question()).toBeNull()
    expect(screen.queryByLabelText("Důvod")).toBeNull()
  })

  it("stays open until the answer comes", async () => {
    const answer = Promise.withResolvers<void>()
    await show(() => answer.promise)
    await open()
    await userEvent.type(screen.getByLabelText("Důvod"), "Nic neporušuje")
    await userEvent.click(screen.getByRole("button", { name: "Zamítnout" }))

    await userEvent.keyboard("{Escape}")
    expect(question()).toBeNull()
    expect(screen.getByLabelText("Důvod")).toBeInTheDocument()

    answer.resolve()
    await waitFor(() => expect(screen.queryByLabelText("Důvod")).toBeNull())
  })
})
