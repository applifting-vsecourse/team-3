import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { InviteProfileWall } from "@/features/invites/components/InviteProfileWall"

const CODE = "q3Zr1hXkE0bLw9yT2vNcAa"
const FROM = encodeURIComponent(`/pozvanka/${CODE}`)
const inviter = (upcomingEventsCount: number) => ({
  id: "u1",
  nickname: "Tomáš Novák",
  interests: ["Volejbal"],
  upcomingEventsCount,
})

describe("the blurred „Kam jde“ behind an invite (#554)", () => {
  it("draws as many blurred cards as the API counts, hidden from screen readers and Tab", async () => {
    await renderWithRouter(
      <InviteProfileWall
        code={CODE}
        inviter={inviter(2)}
      />,
    )

    const placeholders = screen.getByTestId("invite-wall-placeholders")
    expect(placeholders).toHaveAttribute("aria-hidden", "true")
    expect(placeholders).toHaveAttribute("inert")
    expect(placeholders).toHaveClass("blur-sm", "pointer-events-none", "select-none")
    expect(within(placeholders).getAllByRole("listitem", { hidden: true })).toHaveLength(2)
    // drawn, not data: nothing in the cards to read
    expect(placeholders).toHaveTextContent("")
    expect(within(placeholders).queryAllByRole("link", { hidden: true })).toHaveLength(0)
  })

  it("never draws more than a friend's Kam jde shows (3)", async () => {
    await renderWithRouter(
      <InviteProfileWall
        code={CODE}
        inviter={inviter(7)}
      />,
    )
    const placeholders = screen.getByTestId("invite-wall-placeholders")
    expect(within(placeholders).getAllByRole("listitem", { hidden: true })).toHaveLength(3)
  })

  it("the wall is real text a screen reader gets: the question, why, and the two ways on", async () => {
    await renderWithRouter(
      <InviteProfileWall
        code={CODE}
        inviter={inviter(1)}
      />,
    )

    const section = screen.getByRole("region", { name: "Kam jde" })
    expect(
      within(section).getByText("Chceš vidět, na jaké akce Tomáš Novák chodí?"),
    ).toBeInTheDocument()
    expect(
      within(section).getByText(
        "Zaregistruj se a pošli žádost o přátelství. Až ji přijme, uvidíte navzájem, kam chodíte.",
      ),
    ).toBeInTheDocument()
    // sign-up first (primary), signing in beside it; both carry the invite
    const links = within(section).getAllByRole("link")
    expect(links.map((link) => link.textContent)).toEqual(["Zaregistrovat se", "Přihlásit se"])
    expect(links[0]).toHaveAttribute("href", `/signup?from=${FROM}`)
    expect(links[1]).toHaveAttribute("href", `/login?from=${FROM}`)
  })

  it("no upcoming public event: no pretend cards, an honest line, the same way on", async () => {
    await renderWithRouter(
      <InviteProfileWall
        code={CODE}
        inviter={inviter(0)}
      />,
    )

    expect(screen.queryByTestId("invite-wall-placeholders")).not.toBeInTheDocument()
    expect(screen.getByText(/Zrovna žádnou nadcházející veřejnou akci nemá\./)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Zaregistrovat se" })).toBeInTheDocument()
  })

  it("while the invite loads: a status placeholder, no wall yet", async () => {
    await renderWithRouter(<InviteProfileWall code={CODE} />)

    expect(screen.getByRole("status", { name: "Načítám pozvánku" })).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  // seen on the stack: `blur` makes the cards a stacking context painted over plain blocks, so
  // the wall must be lifted above them or it reads blurred (jsdom paints nothing: the classes)
  it("the wall sits above the blurred cards", async () => {
    await renderWithRouter(
      <InviteProfileWall
        code={CODE}
        inviter={inviter(2)}
      />,
    )

    expect(screen.getByTestId("invite-wall")).toHaveClass("relative", "z-10")
    expect(screen.getByTestId("invite-wall-placeholders")).toHaveClass("blur-sm")
  })
})
