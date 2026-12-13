import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { NotifyPastPeople } from "./NotifyPastPeople"

describe("NotifyPastPeople (QA-A062)", () => {
  it("says how many people hear of it, and turns off with a click", async () => {
    const onCheckedChange = vi.fn()
    render(
      <NotifyPastPeople
        count={4}
        isChecked
        onCheckedChange={onCheckedChange}
      />,
    )

    const box = screen.getByRole("checkbox", { name: "Dát vědět lidem z minula (4)" })
    expect(box).toBeChecked()
    expect(box).toHaveAccessibleDescription(
      "Kdo byl na minulé akci, dostane upozornění, že pořádáš další termín.",
    )
    await userEvent.click(box)
    expect(onCheckedChange).toHaveBeenCalledWith(false)
  })
})
