import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { MakePublicDialog } from "./MakePublicDialog"

describe("making a closed group public (QA-A094)", () => {
  it("says how many requests it approves before the save, which goes on only when confirmed", async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <MakePublicDialog
        requestCount={3}
        isOpen
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    )

    expect(screen.getByRole("dialog", { name: "Schválit čekající žádosti?" })).toHaveTextContent(
      "3 žádosti o členství se tím schválí, každý dostane upozornění.",
    )
    await userEvent.click(screen.getByRole("button", { name: "Uložit a schválit" }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it("„Zpět“ saves nothing", async () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <MakePublicDialog
        requestCount={1}
        isOpen
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Zpět" }))
    expect(onCancel).toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it("still asks when the requests couldn't be counted (QA-A318)", () => {
    render(
      <MakePublicDialog
        requestCount={null}
        isOpen
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Čekající žádosti o členství se tím schválí, každý dostane upozornění.",
    )
  })
})
