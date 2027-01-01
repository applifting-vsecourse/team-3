import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { OnboardingExit } from "./OnboardingExit"

function renderExit({ isSaving = false, error }: { isSaving?: boolean; error?: string } = {}) {
  const onStay = vi.fn()
  const onLeave = vi.fn()
  render(
    <OnboardingExit
      isSaving={isSaving}
      error={error}
      onStay={onStay}
      onLeave={onLeave}
      onRestoreFocus={vi.fn()}
    />,
  )
  return { onStay, onLeave }
}

describe("OnboardingExit", () => {
  it("asks as a short question without a cross", () => {
    renderExit()

    const dialog = screen.getByRole("dialog", { name: "Odejít z průvodce?" })
    expect(dialog).toHaveAttribute("data-shape", "question")
    expect(screen.queryByRole("button", { name: "Zavřít" })).not.toBeInTheDocument()
  })

  it("covers the bottom navigation as the guide under it does", () => {
    renderExit()

    expect(screen.getByRole("dialog")).toHaveClass("max-md:bottom-0")
    expect(document.querySelector("[data-slot=dialog-overlay]")).not.toHaveClass("max-md:bottom-16")
  })

  it("stays or leaves by the two buttons", async () => {
    const { onStay, onLeave } = renderExit()

    await userEvent.click(screen.getByRole("button", { name: "Zůstat v průvodci" }))
    expect(onStay).toHaveBeenCalledOnce()
    expect(onLeave).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole("button", { name: "Odejít bez uložení" }))
    expect(onLeave).toHaveBeenCalledOnce()
  })

  it("gives the focus to staying, so a stray Enter keeps the picks", async () => {
    const { onStay, onLeave } = renderExit()

    expect(screen.getByRole("button", { name: "Zůstat v průvodci" })).toHaveFocus()
    await userEvent.keyboard("{Enter}")

    expect(onStay).toHaveBeenCalledOnce()
    expect(onLeave).not.toHaveBeenCalled()
  })

  it("stays on Esc", async () => {
    const { onStay } = renderExit()

    await userEvent.keyboard("{Escape}")

    expect(onStay).toHaveBeenCalledOnce()
  })

  it("can't be closed while leaving is on its way", async () => {
    const { onStay } = renderExit({ isSaving: true })

    await userEvent.keyboard("{Escape}")

    expect(onStay).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Zůstat v průvodci" })).toBeDisabled()
  })

  it("says why leaving failed", () => {
    renderExit({ error: "Jsi bez připojení." })

    expect(screen.getByRole("alert")).toHaveTextContent("Jsi bez připojení.")
  })
})
