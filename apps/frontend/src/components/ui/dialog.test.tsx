import { useState } from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Dialog, DialogClose, DialogContent, DialogTitle } from "./dialog"

type Shape = React.ComponentProps<typeof DialogContent>["shape"]

const renderDialog = (shape: Shape = "question", onOpenChange = vi.fn(), isSending = false) => {
  render(
    <Dialog
      open
      isSending={isSending}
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

/** As most windows of the app: opened by a state, without a `DialogTrigger`. */
function OpenedByState({ hasField = false }: { hasField?: boolean }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button onClick={() => setIsOpen(true)}>Otevřít</button>
      <Dialog
        open={isOpen}
        onOpenChange={setIsOpen}
      >
        <DialogContent shape="panel">
          <DialogTitle>Pozvánka</DialogTitle>
          {hasField ? <input autoFocus /> : null}
        </DialogContent>
      </Dialog>
    </>
  )
}

describe("DialogContent", () => {
  it.each([false, true])(
    "gives the focus back to what opened it, without a trigger too (autoFocus inside: %s)",
    async (hasField) => {
      render(<OpenedByState hasField={hasField} />)
      const opener = screen.getByRole("button", { name: "Otevřít" })
      await userEvent.click(opener)
      expect(await screen.findByRole("dialog")).toContainElement(
        document.activeElement as HTMLElement,
      )

      await userEvent.keyboard("{Escape}")

      await waitFor(() => expect(opener).toHaveFocus())
    },
  )

  it("says that it covers the bottom navigation, so a question over it reaches the edge too", () => {
    renderDialog("free")
    expect(screen.getByRole("dialog")).toHaveAttribute("data-covers-navigation", "true")
  })

  it("is never taller than the screen and scrolls inside (QA-A457)", () => {
    renderDialog()

    expect(screen.getByRole("dialog")).toHaveClass(
      "max-md:max-h-[calc(100dvh-8rem)]",
      "md:max-h-[calc(100dvh-var(--keyboard)-2rem)]",
    )
    expect(document.querySelector("[data-slot=dialog-body]")).toHaveClass("overflow-y-auto")
  })

  it("keeps the handle and the cross out of what scrolls", () => {
    renderDialog("panel")

    const body = document.querySelector("[data-slot=dialog-body]")
    expect(body).toContainElement(screen.getByRole("heading"))
    expect(body).not.toContainElement(screen.getByRole("button", { name: "Zavřít" }))
    expect(body?.querySelector("[data-slot=dialog-handle]")).toBeNull()
  })

  it("doesn't close while what was confirmed is on its way", () => {
    const onOpenChange = renderDialog("panel", vi.fn(), true)

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    fireEvent.click(screen.getByRole("button", { name: "Zavřít" }))
    pull(120)

    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("its cross and „Zpět“ can't be pressed while sending, and look like it", () => {
    render(
      <Dialog
        open
        isSending
      >
        <DialogContent shape="panel">
          <DialogTitle>Nahlásit akci</DialogTitle>
          <DialogClose asChild>
            <button type="button">Zpět</button>
          </DialogClose>
        </DialogContent>
      </Dialog>,
    )

    expect(screen.getByRole("button", { name: "Zavřít" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Zpět" })).toBeDisabled()
  })

  it("stands above the bottom navigation on a phone, the darkening too", () => {
    renderDialog("panel")

    expect(screen.getByRole("dialog")).toHaveClass("max-md:bottom-16", "md:right-0")
    expect(document.querySelector("[data-slot=dialog-overlay]")).toHaveClass("max-md:bottom-16")
  })

  it("darkens the bottom navigation too while sending: leaving would hide that it failed", () => {
    renderDialog("panel", vi.fn(), true)

    expect(document.querySelector("[data-slot=dialog-overlay]")).not.toHaveClass("max-md:bottom-16")
  })

  it("covers the bottom navigation when it must be answered", () => {
    renderDialog("required")

    expect(screen.getByRole("dialog")).toHaveClass("max-md:bottom-0")
    expect(document.querySelector("[data-slot=dialog-overlay]")).not.toHaveClass("max-md:bottom-16")
    expect(document.querySelector("[data-slot=dialog-handle]")).toBeNull()
  })

  it.each(["panel", "question", "required", "free"] as const)(
    "dims the page the same behind every shape (%s)",
    (shape) => {
      renderDialog(shape)

      expect(document.querySelector("[data-slot=dialog-overlay]")).toHaveClass("bg-black/50")
    },
  )

  it("has a cross with content, a short question has its „Zpět“", () => {
    renderDialog("panel")
    expect(screen.getByRole("button", { name: "Zavřít" })).toBeInTheDocument()
  })

  it("has no cross in a short question", () => {
    renderDialog("question")
    expect(screen.queryByRole("button", { name: "Zavřít" })).toBeNull()
  })

  it("a short question is narrower than a panel on desktop", () => {
    renderDialog("question")
    expect(screen.getByRole("dialog")).toHaveClass("md:max-w-[440px]")
  })

  describe("pulled by anything in it, not only by the handle", () => {
    const at = (clientX: number, clientY: number) => {
      const touch = { clientX, clientY }
      return { touches: [touch], changedTouches: [touch] }
    }
    const drag = (target: Element, y: number, x = 0) => {
      fireEvent.touchStart(target, at(50, 100))
      fireEvent.touchMove(target, at(50 + x / 2, 100 + y / 2))
      fireEvent.touchMove(target, at(50 + x, 100 + y))
      fireEvent.touchEnd(target, { ...at(50 + x, 100 + y), touches: [] })
    }

    it("closes, a small move puts it back", () => {
      const onOpenChange = renderDialog("panel")

      drag(screen.getByRole("heading"), 40)
      expect(onOpenChange).not.toHaveBeenCalled()
      expect(screen.getByRole("dialog").style.translate).toBe("")

      drag(screen.getByRole("heading"), 120)
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })

    it("scrolls instead while the content isn't at its top, or the finger goes up or aside", () => {
      const onOpenChange = renderDialog("panel")
      const body = document.querySelector("[data-slot=dialog-body]") as HTMLElement

      drag(screen.getByRole("heading"), -120)
      drag(screen.getByRole("heading"), 100, 150)
      body.scrollTop = 30
      drag(screen.getByRole("heading"), 120)

      expect(onOpenChange).not.toHaveBeenCalled()
    })

    it("leaves a field to its own gesture", () => {
      render(
        <Dialog
          open
          onOpenChange={() => expect.unreachable()}
        >
          <DialogContent shape="panel">
            <DialogTitle>Nahlásit akci</DialogTitle>
            <textarea aria-label="Popis" />
          </DialogContent>
        </Dialog>,
      )

      drag(screen.getByRole("textbox"), 200)
    })

    it("doesn't close a question that must be answered", () => {
      const onOpenChange = renderDialog("required")

      drag(screen.getByRole("heading"), 200)

      expect(onOpenChange).not.toHaveBeenCalled()
    })
  })

  it("closes when pulled down far enough, a small move puts it back", () => {
    const onOpenChange = renderDialog("panel")

    pull(40)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog").style.translate).toBe("")

    pull(120)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("sits on the keyboard while typing, on a phone and on a tablet", () => {
    vi.stubGlobal("visualViewport", {
      height: window.innerHeight - 300,
      offsetTop: 0,
      scale: 1,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    renderDialog("panel")

    const dialog = screen.getByRole("dialog")
    expect(dialog).toHaveClass("max-md:bottom-(--keyboard)", "md:bottom-(--keyboard)")
    expect(dialog.style.getPropertyValue("--keyboard")).toBe("300px")
  })
})
