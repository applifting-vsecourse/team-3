import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"

import { GroupTypeIcon } from "./GroupTypeIcon"

const group = {
  type: "closed",
  viewerMembership: null,
  recruitingPaused: false,
} as unknown as GroupDetail

const EXPLANATION = "Neveřejná skupinaSprávce schvaluje žádosti o členství."

describe("GroupTypeIcon (#98)", () => {
  it("names the type and explains it under the mouse", async () => {
    render(<GroupTypeIcon group={group} />)
    const icon = screen.getByRole("button", { name: "Neveřejná skupina" })
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument()

    await userEvent.hover(icon)

    expect(await screen.findByRole("tooltip")).toHaveTextContent(EXPLANATION)
  })

  it("is described to a screen reader also while closed", () => {
    render(<GroupTypeIcon group={group} />)

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Neveřejná skupina" })).toHaveAccessibleDescription(
      "Správce schvaluje žádosti o členství.",
    )
  })

  it("the second tap closes it, the third opens it again", async () => {
    render(<GroupTypeIcon group={group} />)
    const icon = screen.getByRole("button", { name: "Neveřejná skupina" })
    const tap = () => userEvent.pointer({ keys: "[TouchA]", target: icon })

    await tap()
    expect(screen.getByRole("tooltip")).toBeInTheDocument()
    await tap()
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument()
    await tap()
    expect(screen.getByRole("tooltip")).toBeInTheDocument()
  })

  it("explains it on keyboard focus, Esc closes it", async () => {
    render(<GroupTypeIcon group={group} />)

    await userEvent.tab()
    expect(await screen.findByRole("tooltip")).toBeInTheDocument()
    await userEvent.keyboard("{Escape}")

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument()
  })

  it("opens on a tap, where there is no mouse to hover with", async () => {
    render(<GroupTypeIcon group={group} />)
    const icon = screen.getByRole("button", { name: "Neveřejná skupina" })

    fireEvent.pointerDown(icon, { pointerType: "touch" })
    fireEvent.pointerUp(icon, { pointerType: "touch" })
    fireEvent.click(icon)

    expect(await screen.findByRole("tooltip")).toHaveTextContent(EXPLANATION)
  })

  it("tells the admin that the requests are theirs to decide", async () => {
    render(
      <GroupTypeIcon group={{ ...group, viewerMembership: { role: "admin", status: "active" } }} />,
    )

    await userEvent.tab()

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Žádosti schvaluješ ty.")
  })
})
