import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { SkipLink } from "./SkipLink"

describe("SkipLink (QA-A069)", () => {
  it("is the first Tab stop and moves the focus to the page's main content", async () => {
    const user = userEvent.setup()
    render(
      <>
        <SkipLink />
        <header>
          <a href="/">HobbyHub</a>
        </header>
        <main>
          <h1>Akce</h1>
        </main>
      </>,
    )

    await user.tab()
    const link = screen.getByRole("link", { name: "Přeskočit na obsah" })
    expect(link).toHaveFocus()

    await user.click(link)
    const main = screen.getByRole("main")
    expect(main).toHaveFocus()
    expect(main).toHaveAttribute("tabindex", "-1")
  })
})
