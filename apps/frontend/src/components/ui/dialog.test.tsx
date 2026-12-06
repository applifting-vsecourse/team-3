import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Dialog, DialogContent, DialogTitle } from "./dialog"

describe("DialogContent (QA-A457)", () => {
  it("is never taller than the screen and scrolls inside", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Smazat účet?</DialogTitle>
        </DialogContent>
      </Dialog>,
    )

    expect(screen.getByRole("dialog")).toHaveClass("max-h-[calc(100dvh-2rem)]", "overflow-y-auto")
  })
})
