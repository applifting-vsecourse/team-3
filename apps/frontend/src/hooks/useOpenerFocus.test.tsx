import { useRef, useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it } from "vitest"

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"

import { useOpenerFocus } from "./useOpenerFocus"

/** A list whose row leaves with the decision; the heading is where the focus goes then. */
function Requests() {
  const [isOpen, setIsOpen] = useState(false)
  const [hasRequest, setHasRequest] = useState(true)
  const heading = useRef<HTMLHeadingElement>(null)
  const openerFocus = useOpenerFocus(heading)
  return (
    <>
      <h2
        ref={heading}
        tabIndex={-1}
      >
        Další žádost
      </h2>
      {hasRequest ? <button onClick={() => setIsOpen(true)}>Zamítnout</button> : null}
      <Dialog
        open={isOpen}
        onOpenChange={setIsOpen}
      >
        <DialogContent
          shape="question"
          aria-describedby={undefined}
          {...openerFocus}
        >
          <DialogTitle>Zamítnout žádost?</DialogTitle>
          <button onClick={() => setIsOpen(false)}>Zpět</button>
          <button
            onClick={() => {
              setHasRequest(false)
              setIsOpen(false)
            }}
          >
            Potvrdit
          </button>
        </DialogContent>
      </Dialog>
    </>
  )
}

const click = (name: string) => userEvent.click(screen.getByRole("button", { name }))

/** As in Safari: the click works, the button doesn't get the focus. */
const clickWithoutFocus = (name: string) => {
  const button = screen.getByRole("button", { name })
  button.addEventListener("mousedown", (event) => event.preventDefault(), { once: true })
  return userEvent.click(button)
}

it("gives the focus back to the button the window was opened with", async () => {
  render(<Requests />)
  await click("Zamítnout")
  await click("Zpět")
  expect(screen.getByRole("button", { name: "Zamítnout" })).toHaveFocus()
})

it("moves the focus on once that button has left the page", async () => {
  render(<Requests />)
  await click("Zamítnout")
  await click("Potvrdit")
  expect(screen.getByRole("heading", { name: "Další žádost" })).toHaveFocus()
})

it("moves the focus on where a click doesn't focus the button, too", async () => {
  render(<Requests />)
  await clickWithoutFocus("Zamítnout")
  await click("Potvrdit")
  expect(screen.getByRole("heading", { name: "Další žádost" })).toHaveFocus()
})
