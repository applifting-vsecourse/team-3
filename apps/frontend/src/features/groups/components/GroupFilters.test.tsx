import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { GroupFilters } from "./GroupFilters"

// without a catalog the activity and locality chips wait, the search and the toggle don't
describe("GroupFilters: search and „Jen s nadcházející akcí“ (#535)", () => {
  it("writes the search once typing stops", async () => {
    const onChange = vi.fn()
    render(
      <GroupFilters
        search={{}}
        catalog={undefined}
        onChange={onChange}
      />,
    )

    await userEvent.type(screen.getByRole("searchbox", { name: "Hledat skupinu" }), "Vinohrady")
    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ q: "Vinohrady" }))
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it("shows the URL's search and switches the toggle", async () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <GroupFilters
        search={{ q: "deskovky" }}
        catalog={undefined}
        onChange={onChange}
      />,
    )

    expect(screen.getByRole("searchbox", { name: "Hledat skupinu" })).toHaveValue("deskovky")
    const toggle = screen.getByRole("button", { name: "Jen s nadcházející akcí" })
    expect(toggle).toHaveAttribute("aria-pressed", "false")
    await userEvent.click(toggle)
    expect(onChange).toHaveBeenCalledWith({ akce: "nadchazejici" })

    rerender(
      <GroupFilters
        search={{ q: "deskovky", akce: "nadchazejici" }}
        catalog={undefined}
        onChange={onChange}
      />,
    )
    await userEvent.click(screen.getByRole("button", { name: "Jen s nadcházející akcí" }))
    expect(onChange).toHaveBeenLastCalledWith({ akce: undefined })
  })
})
