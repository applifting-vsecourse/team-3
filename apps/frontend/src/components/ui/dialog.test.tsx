import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Dialog, DialogContent, DialogTitle } from "./dialog"

type Shape = React.ComponentProps<typeof DialogContent>["shape"]

const renderDialog = (shape?: Shape, onOpenChange = vi.fn()) => {
  render(
    <Dialog
      open
      onOpenChange={onOpenChange}
    >
      <DialogContent shape={shape}>
        <DialogTitle>Smazat účet?</DialogTitle>
      </DialogContent>
    </Dialog>,
  )
  return onOpenChange
}

const pull = (distance: number) => {
  const handle = document.querySelector("[data-slot=dialog-handle]") as HTMLElement
  fireEvent.pointerDown(handle, { clientY: 100 })
  fireEvent.pointerMove(handle, { clientY: 100 + distance })
  fireEvent.pointerUp(handle, { clientY: 100 + distance })
}

afterEach(() => vi.unstubAllGlobals())

describe("DialogContent", () => {
  it("is never taller than the screen and scrolls inside (QA-A457)", () => {
    renderDialog()

    expect(screen.getByRole("dialog")).toHaveClass(
      "max-md:max-h-[calc(100dvh-8rem)]",
      "md:max-h-[calc(100dvh-2rem)]",
      "overflow-y-auto",
    )
  })

  it("stands above the bottom navigation on a phone, the darkening too", () => {
    renderDialog("panel")

    expect(screen.getByRole("dialog")).toHaveClass("max-md:bottom-16", "md:right-0")
    expect(document.querySelector("[data-slot=dialog-overlay]")).toHaveClass("max-md:bottom-16")
  })

  it("covers the bottom navigation when it must be answered", () => {
    renderDialog("required")

    expect(screen.getByRole("dialog")).toHaveClass("max-md:bottom-0")
    expect(document.querySelector("[data-slot=dialog-overlay]")).not.toHaveClass("max-md:bottom-16")
    expect(document.querySelector("[data-slot=dialog-handle]")).toBeNull()
  })

  it("has a cross with content, a short question has its „Zpět“", () => {
    renderDialog("panel")
    expect(screen.getByRole("button", { name: "Zavřít" })).toBeInTheDocument()
  })

  it("has no cross in a short question", () => {
    renderDialog("question")
    expect(screen.queryByRole("button", { name: "Zavřít" })).toBeNull()
  })

  it("closes when pulled down far enough, a small move puts it back", () => {
    const onOpenChange = renderDialog("panel")

    pull(40)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog").style.translate).toBe("")

    pull(120)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("sits on the keyboard while typing on a phone", () => {
    vi.stubGlobal("visualViewport", {
      height: window.innerHeight - 300,
      offsetTop: 0,
      scale: 1,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    renderDialog("panel")

    const dialog = screen.getByRole("dialog")
    expect(dialog).toHaveClass("max-md:bottom-(--keyboard)")
    expect(dialog.style.getPropertyValue("--keyboard")).toBe("300px")
  })
})
