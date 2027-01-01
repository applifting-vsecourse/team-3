import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { ManagedParticipants } from "./ManagedParticipants"

describe("ManagedParticipants", () => {
  it("lists who is coming by name, with the count in the heading", async () => {
    await renderWithRouter(
      <ManagedParticipants
        participants={[
          { id: "u2", nickname: "Jana Malá", fullName: null },
          { id: "u3", nickname: "Tomáš Novák", fullName: null },
        ]}
        error={undefined}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByRole("heading", { name: "Účastníci (2)" })).toBeInTheDocument()
    // in the order they got their place, as the API sends them
    const [first, second] = screen.getAllByRole("listitem")
    expect(within(first!).getByText("Jana Malá")).toBeInTheDocument()
    expect(within(second!).getByText("Tomáš Novák")).toBeInTheDocument()
  })

  it("says who of them organizes the event", async () => {
    await renderWithRouter(
      <ManagedParticipants
        participants={[
          { id: "u2", nickname: "Jana Malá", fullName: null },
          { id: "u3", nickname: "Tomáš Novák", fullName: null },
        ]}
        error={undefined}
        onRetry={vi.fn()}
        organizerId="u2"
      />,
    )

    const [organizer, other] = screen.getAllByRole("listitem")
    expect(organizer).toHaveTextContent("Pořádá akci")
    expect(other).not.toHaveTextContent("Pořádá akci")
  })

  it("says in one sentence that nobody is in yet", async () => {
    await renderWithRouter(
      <ManagedParticipants
        participants={[]}
        error={undefined}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByRole("heading", { name: "Účastníci (0)" })).toBeInTheDocument()
    expect(screen.getByText("Až se někdo přihlásí, uvidíš ho tady.")).toBeInTheDocument()
  })

  it("on a cancelled event says nobody was in, not that someone may still come (#183)", async () => {
    await renderWithRouter(
      <ManagedParticipants
        participants={[]}
        error={undefined}
        onRetry={vi.fn()}
        isCancelled
      />,
    )

    expect(screen.getByText("Na akci nikdo nebyl přihlášený.")).toBeInTheDocument()
    expect(screen.queryByText("Až se někdo přihlásí, uvidíš ho tady.")).not.toBeInTheDocument()
  })

  it("shows that it is loading", async () => {
    await renderWithRouter(
      <ManagedParticipants
        participants={undefined}
        error={undefined}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByLabelText("Načítám účastníky")).toHaveAttribute("aria-busy", "true")
    expect(screen.queryByRole("list")).not.toBeInTheDocument()
  })

  it("an error says so and offers a retry", async () => {
    const onRetry = vi.fn()
    await renderWithRouter(
      <ManagedParticipants
        participants={undefined}
        error={new Error("HTTP 500")}
        onRetry={onRetry}
      />,
    )

    expect(screen.getByText("Účastníky se nepodařilo načíst")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it("each name leads to the participant's public profile (#289)", async () => {
    await renderWithRouter(
      <ManagedParticipants
        participants={[
          { id: "u2", nickname: "Jana Malá", fullName: null },
          { id: "u3", nickname: "Tomáš Novák", fullName: null },
        ]}
        error={undefined}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByRole("link", { name: "Jana Malá" })).toHaveAttribute("href", "/uzivatele/u2")
    expect(screen.getByRole("link", { name: "Tomáš Novák" })).toHaveAttribute(
      "href",
      "/uzivatele/u3",
    )
  })

  it("removes a participant only after a confirmation, never a kept one (#60)", async () => {
    const jana = { id: "u2", nickname: "Jana Malá", fullName: null }
    const onRemove = vi.fn(() => Promise.resolve())
    await renderWithRouter(
      <ManagedParticipants
        participants={[{ id: "u1", nickname: "Pořadatel", fullName: null }, jana]}
        error={undefined}
        onRetry={vi.fn()}
        keptIds={["u1"]}
        onRemove={onRemove}
      />,
    )
    expect(screen.queryByRole("button", { name: "Odebrat z akce: Pořadatel" })).toBeNull()

    await userEvent.click(screen.getByRole("button", { name: "Odebrat z akce: Jana Malá" }))
    const dialog = screen.getByRole("dialog", { name: "Odebrat z akce?" })
    expect(onRemove).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole("button", { name: "Odebrat" }))

    expect(onRemove).toHaveBeenCalledExactlyOnceWith(jana)
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })
})
