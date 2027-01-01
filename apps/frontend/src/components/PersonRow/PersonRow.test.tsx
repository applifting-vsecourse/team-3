import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PersonRow } from "./PersonRow"

describe("PersonRow profile link", () => {
  it("links a user name to the public profile", async () => {
    await renderWithRouter(
      <PersonRow
        name="Jana"
        userId="user-1"
      />,
    )
    expect(screen.getByRole("link", { name: "Jana" })).toHaveAttribute("href", "/uzivatele/user-1")
  })
  it("has one link per person, named by the name — the avatar is no second, nameless link (QA-08)", async () => {
    const { container } = await renderWithRouter(
      <PersonRow
        name="Jana Nováková"
        userId="user-1"
        description="Organizátorka"
      />,
    )
    expect(screen.getAllByRole("link")).toHaveLength(1)
    expect(container.querySelectorAll("a")).toHaveLength(1)
    expect(screen.getByRole("link", { name: "Jana Nováková" })).toHaveAttribute(
      "href",
      "/uzivatele/user-1",
    )
    // the initials stay out of the link's name and of the tree
    expect(screen.getByText("JN").closest("[aria-hidden='true']")).not.toBeNull()
  })
  it("keeps a group or an unspecified person as plain text", async () => {
    await renderWithRouter(
      <PersonRow
        name="Běžci"
        description="Skupina"
      />,
    )
    expect(screen.getByText("Běžci")).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })
})

describe("PersonRow full name (#346)", () => {
  it("shows the full name after the nickname, outside the link's name, only when it came", async () => {
    const { rerender } = await renderWithRouter(
      <PersonRow
        name="Petra N."
        fullName="Petra Nováková"
        userId="user-1"
      />,
    )
    expect(screen.getByRole("link", { name: "Petra N." })).toBeInTheDocument()
    expect(screen.getByText("Petra Nováková")).toBeInTheDocument()

    rerender(
      <PersonRow
        name="Petra N."
        fullName={null}
        userId="user-1"
      />,
    )
    expect(screen.queryByText("Petra Nováková")).not.toBeInTheDocument()
  })
})

describe("PersonRow endAction", () => {
  it("stands beside the person's text, not under the name", async () => {
    await renderWithRouter(
      <PersonRow
        name="Petra N."
        userId="user-1"
        endAction={<button type="button">Odebrat</button>}
      />,
    )
    const text = screen.getByRole("link", { name: "Petra N." }).parentElement
    expect(text).not.toContainElement(screen.getByRole("button", { name: "Odebrat" }))
  })
})
