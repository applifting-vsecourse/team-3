import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { PublicProfile } from "@/features/users/api/publicProfile"

import { FriendRequestCard } from "./FriendRequestCard"
import type { RequestDecision } from "./RequestButtons"

const empty = { average: null, count: 0 }
const organized = (id: string) => ({ id }) as PublicProfile["organizedEvents"][number]
const petra = (changes: Partial<PublicProfile> = {}): PublicProfile => ({
  id: "petra",
  nickname: "PetraN",
  fullName: null,
  interests: [
    { id: "run", name: "Běh" },
    { id: "chess", name: "Šachy" },
    { id: "volleyball", name: "Volejbal" },
  ],
  participantSummary: { average: 4.5, count: 6 },
  organizerSummary: empty,
  eventSummary: empty,
  participantRatings: [],
  organizedEvents: [organized("e1"), organized("e2"), organized("e3")],
  organizingEvents: [],
  bio: "Volejbal hraju každý týden.",
  photoKey: null,
  pastEvents: null,
  friendship: "incoming",
  upcomingEvents: null,
  mutualFriendsCount: 2,
  sharedEventsCount: 1,
  ...changes,
})
const me = {
  nickname: "JanaK",
  photoKey: null,
  interests: [{ id: "run" }, { id: "volleyball" }],
}
const show = (
  changes: Partial<PublicProfile> = {},
  decision: Partial<RequestDecision> = {},
  viewer: typeof me | undefined = me,
) => {
  const all = { pending: null, accept: vi.fn(), reject: vi.fn(), ...decision }
  render(
    <FriendRequestCard
      profile={petra(changes)}
      viewer={viewer}
      decision={all}
    />,
  )
  return all
}
const card = () => screen.getByRole("region", { name: /^PetraN si tě chce přidat do\spřátel$/ })
const numbers = () =>
  within(screen.getByRole("list", { name: "Co vás spojuje" }))
    .getAllByRole("listitem")
    .map((item) => item.textContent)

describe("FriendRequestCard (Figma: Profil/Žádost o přátelství)", () => {
  it("says who asks, what we share and what accepting changes", () => {
    show()

    expect(within(card()).getByText("★ 4,5")).toBeInTheDocument()
    expect(within(card()).getByText("3 pořádané akce")).toBeInTheDocument()
    expect(within(card()).getByText("„Volejbal hraju každý týden.“")).toHaveClass("line-clamp-2")
    expect(numbers()).toEqual(["2 společní přátelé", "1 společná akce", "2 společné zájmy"])
    expect(
      within(screen.getByRole("list", { name: "Oba vás baví" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Běh", "Volejbal"])
    expect(
      within(card()).getByText(
        "Když přijmeš, uvidíte navzájem svoje celé jméno a na jaké akce se chystáte.",
      ),
    ).toBeInTheDocument()
  })

  it("with nothing in common, no bio and no events leaves those rows out", () => {
    show({
      interests: [],
      mutualFriendsCount: null,
      sharedEventsCount: null,
      bio: null,
      organizedEvents: [],
      participantSummary: empty,
    })

    expect(screen.queryByRole("list")).not.toBeInTheDocument()
    expect(screen.queryByText(/„|pořádan/)).not.toBeInTheDocument()
    expect(screen.getByText("zatím bez hodnocení")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Přijmout" })).toBeInTheDocument()
  })

  it("names three shared interests and counts the rest", () => {
    const interests = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id }))
    show({ interests }, {}, { ...me, interests })

    expect(
      within(screen.getByRole("list", { name: "Oba vás baví" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["a", "b", "c", "a další 2"])
  })

  it("who already sees the full name learns that theirs will be seen too", () => {
    show({ fullName: "Petra Nováková" })

    expect(
      screen.getByText(
        "Když přijmeš, uvidí i tvoje celé jméno a oba uvidíte, na jaké akce se chystáte.",
      ),
    ).toBeInTheDocument()
  })

  it("still decides when the viewer's own profile didn't load", () => {
    render(
      <FriendRequestCard
        profile={petra()}
        decision={{ pending: null, accept: vi.fn(), reject: vi.fn() }}
      />,
    )

    expect(numbers()).toEqual(["2 společní přátelé", "1 společná akce"])
    expect(screen.queryByText("Oba vás baví")).not.toBeInTheDocument()
  })

  it("refuses straight away and accepts", async () => {
    const decision = show()

    await userEvent.click(screen.getByRole("button", { name: "Odmítnout" }))
    expect(decision.reject).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole("button", { name: "Přijmout" }))
    expect(decision.accept).toHaveBeenCalledOnce()
  })

  it("while the answer is sent neither button works, and the focus stays", async () => {
    const decision = show({}, { pending: "accept" })
    const accept = screen.getByRole("button", { name: "Přijmout" })

    await userEvent.click(accept)
    await userEvent.click(screen.getByRole("button", { name: "Odmítnout" }))
    accept.focus()

    expect(accept).toHaveFocus()
    expect(accept).toHaveAttribute("aria-disabled", "true")
    expect(decision.accept).not.toHaveBeenCalled()
    expect(decision.reject).not.toHaveBeenCalled()
  })
})
