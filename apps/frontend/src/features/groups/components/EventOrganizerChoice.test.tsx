import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { EventOrganizerChoice } from "./EventOrganizerChoice"

const myGroups = vi.hoisted(() => vi.fn())
vi.mock("@/features/groups/hooks/useMyGroups", () => ({ useMyGroups: myGroups }))

const show = (groupId: string | null, onSwitch?: (groupId: string | null) => void) =>
  renderWithRouter(
    <QueryClientProvider client={new QueryClient()}>
      <EventOrganizerChoice
        viewerId="u1"
        groupId={groupId}
        onSwitch={onSwitch}
      />
    </QueryClientProvider>,
  )

beforeEach(() => {
  myGroups.mockReturnValue({
    sections: { running: [{ id: "g1", name: "Florbal Letná" }], pending: [], joined: [] },
  })
})

// PO 26. 11.: an admin of a group picks who organizes, the group's form has the visibility
describe("EventOrganizerChoice", () => {
  it("offers „Já“ and each group I run, the current one marked", async () => {
    await show(null)

    expect(screen.getByRole("link", { name: "Já" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("link", { name: "Florbal Letná" })).toHaveAttribute(
      "href",
      "/skupiny/g1/akce/nova",
    )
    // chips, dark once picked: not a second primary button on the form (review #439)
    expect(screen.getByRole("link", { name: "Já" })).toHaveClass("bg-foreground", "rounded-full")
    expect(screen.getByRole("link", { name: "Florbal Letná" })).toHaveClass("bg-background")
  })

  it("the group's form marks the group", async () => {
    await show("g1")

    expect(screen.getByRole("link", { name: "Florbal Letná" })).toHaveAttribute(
      "aria-current",
      "page",
    )
    expect(screen.getByRole("link", { name: "Já" })).toHaveAttribute("href", "/akce/nova")
  })

  // QA-11: the page carries what is typed to the other form
  it("tells the page where a switch goes, before the other form opens", async () => {
    const onSwitch = vi.fn()
    await show(null, onSwitch)

    // review #521: not all of it — the activity and who sees it follow the organizer
    expect(
      screen.getByText(
        /Po přepnutí vyplněné údaje zůstanou, jen aktivita a „Kdo akci uvidí“ se můžou změnit/,
      ),
    ).toBeInTheDocument()
    // the current form is no switch; a new tab opens its own empty form
    fireEvent.click(screen.getByRole("link", { name: "Já" }))
    fireEvent.click(screen.getByRole("link", { name: "Florbal Letná" }), { ctrlKey: true })
    expect(onSwitch).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("link", { name: "Florbal Letná" }))
    expect(onSwitch).toHaveBeenCalledExactlyOnceWith("g1")
  })

  it("from the group's form back to „Já“", async () => {
    const onSwitch = vi.fn()
    await show("g1", onSwitch)

    fireEvent.click(screen.getByRole("link", { name: "Já" }))
    expect(onSwitch).toHaveBeenCalledExactlyOnceWith(null)
  })

  it("nothing for who runs no group", async () => {
    myGroups.mockReturnValue({ sections: { running: [], pending: [], joined: [] } })
    await show(null)

    expect(screen.queryByRole("navigation", { name: "Kdo akci pořádá" })).not.toBeInTheDocument()
  })
})
