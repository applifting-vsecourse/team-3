import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"
import { stubResizableWindow } from "@/test/stubResizableWindow"

import { joinCountSentence } from "@/features/groups/lib/joinCountSentence"

import { GroupManagement } from "./GroupManagement"

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock("@/lib/api-client", () => ({ api }))
vi.mock("sonner", () => ({ toast }))

// Figma D-07: Tomáš's group with two requests and five members
const members = {
  requests: [
    {
      userId: "u-jakub",
      nickname: "Jakub Král",
      fullName: null,
      role: "member",
      since: "2026-10-21T10:00:00Z",
      message: "Ahoj, v Pardubicích jsem hrál krajskou ligu v obraně. Rád bych se přidal.",
    },
    {
      userId: "u-petr",
      nickname: "Petr Holub",
      fullName: null,
      role: "member",
      since: "2026-10-22T10:00:00Z",
      message: null,
    },
  ],
  members: [
    {
      userId: "u-tomas",
      nickname: "Tomáš Dvořák",
      fullName: null,
      role: "admin",
      since: "2026-09-01T10:00:00Z",
      message: null,
    },
    {
      userId: "u-ondrej",
      nickname: "Ondřej Procházka",
      fullName: null,
      role: "member",
      since: "2026-09-02T10:00:00Z",
      message: null,
    },
  ],
}

const renderManagement = (aloneNextStep?: ReactNode, client = new QueryClient()) =>
  renderWithRouter(
    <QueryClientProvider client={client}>
      <GroupManagement
        groupId="g-florbal"
        aloneNextStep={aloneNextStep}
      />
    </QueryClientProvider>,
  )

afterEach(() => {
  vi.unstubAllGlobals()
})

beforeEach(() => {
  vi.clearAllMocks()
  api.get.mockReset().mockReturnValue({ json: () => Promise.resolve(members) })
  api.post.mockReset().mockResolvedValue(undefined)
})

describe("GroupManagement", () => {
  // #466: whoever wants the group kept hands it over to a member, then may leave
  it("an admin hands the group over to a member after confirming", async () => {
    const user = userEvent.setup()
    await renderManagement()

    // N39: one entry under the members; the only member (not the admin) is picked already
    await user.click(await screen.findByRole("button", { name: "Předat správcovství…" }))
    const dialog = await screen.findByRole("dialog", { name: "Předat správcovství?" })
    expect(within(dialog).queryByRole("radiogroup")).not.toBeInTheDocument()
    expect(dialog).toHaveTextContent("Ondřej Procházka bude správce skupiny a ty běžný člen.")
    expect(api.post).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole("button", { name: "Předat správcovství" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("groups/g-florbal/members/u-ondrej/admin"),
    )
    // said once it went through, whatever the refetched page shows (QA-A331)
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Správcem skupiny je teď Ondřej Procházka"),
    )
    // the members aren't asked for again: no admin any more, the API would answer 403
    expect(api.get).toHaveBeenCalledTimes(1)
  })

  it("with more members the dialog asks to whom, the admins aren't offered (N39)", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue({
      json: () =>
        Promise.resolve({
          ...members,
          members: [
            ...members.members,
            { ...members.members[1], userId: "u-filip", nickname: "Filip Pokorný" },
          ],
        }),
    })
    await renderManagement()

    await user.click(await screen.findByRole("button", { name: "Předat správcovství…" }))
    const dialog = await screen.findByRole("dialog", { name: "Předat správcovství?" })
    const choice = within(dialog).getByRole("radiogroup", { name: "Komu předat správcovství" })
    expect(
      within(choice)
        .getAllByRole("radio")
        .map((radio) => radio.id),
    ).toEqual(["transfer-u-ondrej", "transfer-u-filip"])
    expect(within(dialog).getByRole("button", { name: "Předat správcovství" })).toBeDisabled()

    await user.click(within(choice).getByRole("radio", { name: "Filip Pokorný" }))
    await user.click(within(dialog).getByRole("button", { name: "Předat správcovství" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("groups/g-florbal/members/u-filip/admin"),
    )
  })

  it("„Ponechat“ hands nothing over", async () => {
    const user = userEvent.setup()
    await renderManagement()

    await user.click(await screen.findByRole("button", { name: "Předat správcovství…" }))
    await user.click(await screen.findByRole("button", { name: "Ponechat" }))

    expect(api.post).not.toHaveBeenCalled()
  })

  // #63: removing and blocking sit in the row's „⋯“ menu, each confirmed with what follows
  it("an admin removes a member after confirming, and the dialog says what follows", async () => {
    const user = userEvent.setup()
    await renderManagement()

    // not the admin: all admins are equal (B-054)
    expect(
      screen.queryByRole("button", { name: "Další akce: Tomáš Dvořák" }),
    ).not.toBeInTheDocument()
    await user.click(await screen.findByRole("button", { name: "Další akce: Ondřej Procházka" }))
    await user.click(await screen.findByRole("menuitem", { name: "Odebrat ze skupiny" }))

    const dialog = await screen.findByRole("dialog", { name: "Odebrat ze skupiny?" })
    expect(dialog).toHaveTextContent(
      "Ondřej Procházka přestane být členem skupiny a přijde o místa na nadcházejících akcích jen pro členy.",
    )
    expect(dialog).toHaveTextContent("Přihlášky na veřejné akce skupiny zůstanou.")
    expect(api.post).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole("button", { name: "Odebrat" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("groups/g-florbal/members/u-ondrej/remove"),
    )
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Odebrat ze skupiny?" })).not.toBeInTheDocument(),
    )
  })

  it("removing from a group that recruits nobody doesn't promise a way back (QA-A099)", async () => {
    const user = userEvent.setup()
    await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <GroupManagement
          groupId="g-florbal"
          isRecruitingPaused
        />
      </QueryClientProvider>,
    )

    await user.click(await screen.findByRole("button", { name: "Další akce: Ondřej Procházka" }))
    await user.click(await screen.findByRole("menuitem", { name: "Odebrat ze skupiny" }))

    const dialog = await screen.findByRole("dialog", { name: "Odebrat ze skupiny?" })
    expect(dialog).toHaveTextContent(
      "Vrátit se může na pozvánku od správce, nebo až nábor zase zapneš.",
    )
    expect(dialog).not.toHaveTextContent("kdokoli jiný")
  })

  it("blocking a member says they lose every event of the group and can't come back", async () => {
    const user = userEvent.setup()
    await renderManagement()

    await user.click(await screen.findByRole("button", { name: "Další akce: Ondřej Procházka" }))
    await user.click(await screen.findByRole("menuitem", { name: "Zablokovat" }))

    const dialog = await screen.findByRole("dialog", { name: "Zablokovat ve skupině?" })
    expect(dialog).toHaveTextContent("přijde o místa na všech nadcházejících akcích skupiny")
    expect(dialog).toHaveTextContent("Blokaci můžeš kdykoli zrušit v seznamu Zablokovaní.")
    await user.click(within(dialog).getByRole("button", { name: "Zablokovat" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("groups/g-florbal/members/u-ondrej/block"),
    )
  })

  it("an applicant can be blocked too, so they can't keep asking", async () => {
    const user = userEvent.setup()
    await renderManagement()

    await user.click(await screen.findByRole("button", { name: "Další akce: Jakub Král" }))
    await user.click(await screen.findByRole("menuitem", { name: "Zablokovat" }))

    const dialog = await screen.findByRole("dialog", { name: "Zablokovat ve skupině?" })
    expect(dialog).toHaveTextContent(
      "Žádost o členství se zamítne a Jakub Král už nemůže požádat znovu.",
    )
    await user.click(within(dialog).getByRole("button", { name: "Zablokovat" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("groups/g-florbal/members/u-jakub/block"),
    )
  })

  it("„Ponechat“ removes nobody and gives the focus back to the row's menu", async () => {
    const user = userEvent.setup()
    await renderManagement()

    const menu = await screen.findByRole("button", { name: "Další akce: Ondřej Procházka" })
    await user.click(menu)
    await user.click(await screen.findByRole("menuitem", { name: "Odebrat ze skupiny" }))
    await user.click(await screen.findByRole("button", { name: "Ponechat" }))

    expect(api.post).not.toHaveBeenCalled()
    await waitFor(() => expect(menu).toHaveFocus())
  })

  it("lists the blocked with „Odblokovat“, one tap, no dialog", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue({
      json: () =>
        Promise.resolve({
          ...members,
          blocked: [
            {
              userId: "u-karel",
              nickname: "Karel Novák",
              fullName: null,
              role: "member",
              since: "2026-11-30T10:00:00Z",
              message: null,
            },
          ],
        }),
    })
    await renderManagement()

    expect(await screen.findByRole("heading", { name: "Zablokovaní (1)" })).toBeInTheDocument()
    expect(screen.getByText(/^Blokace od 30\. 11\./)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Odblokovat: Karel Novák" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("groups/g-florbal/members/u-karel/unblock"),
    )
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("nobody blocked: no list of the blocked", async () => {
    await renderManagement()

    await screen.findByRole("heading", { name: "Členové (2)" })
    expect(screen.queryByRole("heading", { name: /Zablokovaní/ })).not.toBeInTheDocument()
  })

  it("a request shows the applicant's message in quotes under them (D-07, #175)", async () => {
    await renderManagement()

    const requests = await screen.findByRole("region", { name: "Žádosti (2)" })
    const [jakub, petr] = within(requests).getAllByRole("listitem")
    expect(
      within(jakub!).getByText(
        "„Ahoj, v Pardubicích jsem hrál krajskou ligu v obraně. Rád bych se přidal.“",
      ),
    ).toBeInTheDocument()
    expect(within(petr!).queryByText(/„/)).not.toBeInTheDocument()
  })

  it("desktop shows requests and members at once, admins labelled", async () => {
    await renderManagement()

    expect(await screen.findByRole("heading", { name: "Žádosti (2)" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Členové (2)" })).toBeInTheDocument()
    expect(screen.getByText("Jakub Král")).toBeInTheDocument()
    // when they asked, as with an event's requests (#304)
    expect(screen.getByText("Žádost z 21. 10. v 12:00")).toBeInTheDocument()
    expect(screen.getByText("Správce skupiny")).toBeInTheDocument()
    expect(screen.getByText("Člen skupiny")).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith("groups/g-florbal/members")
  })

  it("says who came through an invite nobody approved (#352)", async () => {
    api.get.mockReturnValue({
      json: () =>
        Promise.resolve({
          ...members,
          members: [
            members.members[0],
            { ...members.members[1], joinedVia: "link" },
            { ...members.members[1], userId: "u-eva", nickname: "Eva Malá", joinedVia: "email" },
          ],
        }),
    })
    await renderManagement()

    expect(await screen.findByText("Člen skupiny · přes odkaz s pozvánkou")).toBeInTheDocument()
    expect(screen.getByText("Člen skupiny · přes pozvánku e-mailem")).toBeInTheDocument()
  })

  it("mobile puts them in tabs", async () => {
    await renderManagement()

    const requestsTab = await screen.findByRole("tab", { name: "Žádosti (2)" })
    expect(requestsTab).toHaveAttribute("aria-selected", "true")
    expect(screen.getByText("Petr Holub")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("tab", { name: "Členové (2)" }))
    expect(screen.getByText("Ondřej Procházka")).toBeInTheDocument()
  })

  it("approving is one click (#304: the same as an event's requests)", async () => {
    await renderManagement()

    await userEvent.click(
      await screen.findByRole("button", { name: "Schválit žádost: Jakub Král" }),
    )

    expect(api.post).toHaveBeenCalledExactlyOnceWith("groups/g-florbal/requests/u-jakub/approve")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("„Schválit všechny“ asks first, then approves every request (QA-A046)", async () => {
    const user = userEvent.setup()
    await renderManagement()

    await user.click(await screen.findByRole("button", { name: "Schválit všechny (2)" }))
    const dialog = await screen.findByRole("dialog", { name: "Schválit všechny žádosti?" })
    expect(dialog).toHaveTextContent("Do skupiny se přidají 2 lidé.")
    await user.click(within(dialog).getByRole("button", { name: "Schválit všechny" }))

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
    expect(api.post).toHaveBeenCalledWith("groups/g-florbal/requests/u-jakub/approve")
    expect(api.post).toHaveBeenCalledWith("groups/g-florbal/requests/u-petr/approve")
  })

  it("„Schválit všechny“ stays open while the list reloads, and no row can go out twice (review #704)", async () => {
    const user = userEvent.setup()
    const withRequests = (requests: typeof members.requests) => ({
      json: () => Promise.resolve({ ...members, requests }),
    })
    // each approval reloads the list: Jakub is gone from it before Petr's approval is through
    api.get
      .mockReturnValueOnce(withRequests(members.requests))
      .mockReturnValueOnce(withRequests([members.requests[1]!]))
      .mockReturnValue(withRequests([]))
    let finishPetr!: () => void
    api.post
      .mockResolvedValueOnce(undefined)
      .mockReturnValueOnce(new Promise<void>((resolve) => (finishPetr = resolve)))
    await renderManagement()

    await user.click(await screen.findByRole("button", { name: "Schválit všechny (2)" }))
    const dialog = await screen.findByRole("dialog", { name: "Schválit všechny žádosti?" })
    await user.click(within(dialog).getByRole("button", { name: "Schválit všechny" }))

    await waitFor(() => expect(screen.queryByText("Jakub Král")).not.toBeInTheDocument())
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
    // one request left, and the dialog still waits for it
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Zpět" })).toBeDisabled()
    // Petr's approval is on its way: his row can't send another one
    expect(
      screen.getByRole("button", { name: "Schválit žádost: Petr Holub", hidden: true }),
    ).toBeDisabled()

    finishPetr()
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Schváleno žádostí: 2"))
    expect(api.post).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    // the button went with the requests: the focus is on the list, not <body> (review #318)
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Žádosti o členství" })).toHaveFocus(),
    )
  })

  it("„Schválit všechny“ that doesn't get through says why, as one „Schválit“ does (review #704)", async () => {
    const user = userEvent.setup()
    api.post
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Žádost už je vyřízená"))
    await renderManagement()

    await user.click(await screen.findByRole("button", { name: "Schválit všechny (2)" }))
    const dialog = await screen.findByRole("dialog", { name: "Schválit všechny žádosti?" })
    await user.click(within(dialog).getByRole("button", { name: "Schválit všechny" }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Schváleno 1 z 2. Žádost už je vyřízená"),
    )
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("rejecting asks first and says what the applicant will see (#304, as D-03a)", async () => {
    await renderManagement()

    await userEvent.click(
      await screen.findByRole("button", { name: "Zamítnout žádost: Petr Holub" }),
    )

    const dialog = screen.getByRole("dialog", { name: "Zamítnout žádost?" })
    expect(dialog).toHaveAccessibleDescription(
      "Petr Holub uvidí na stránce skupiny zase „Požádat o členství“ a o členství může požádat znovu.",
    )
    expect(api.post).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole("button", { name: "Zpět" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it("confirming rejects that one request and closes the dialog", async () => {
    await renderManagement()

    await userEvent.click(
      await screen.findByRole("button", { name: "Zamítnout žádost: Petr Holub" }),
    )
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Zamítnout" }),
    )

    expect(api.post).toHaveBeenCalledExactlyOnceWith("groups/g-florbal/requests/u-petr/reject")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("a rejection that fails keeps the dialog open to try again", async () => {
    api.post.mockRejectedValueOnce(new Error("Žádost už vyřídil jiný správce."))
    await renderManagement()

    await userEvent.click(
      await screen.findByRole("button", { name: "Zamítnout žádost: Petr Holub" }),
    )
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Zamítnout" }),
    )

    await waitFor(() => expect(api.post).toHaveBeenCalledOnce())
    expect(screen.getByRole("dialog", { name: "Zamítnout žádost?" })).toBeInTheDocument()
  })

  it("deciding one request leaves the others usable (review #318)", async () => {
    let finishJakub!: () => void
    let finishPetr!: () => void
    api.post
      .mockReturnValueOnce(new Promise<void>((resolve) => (finishJakub = resolve)))
      .mockReturnValueOnce(new Promise<void>((resolve) => (finishPetr = resolve)))
    await renderManagement()

    await userEvent.click(
      await screen.findByRole("button", { name: "Schválit žádost: Jakub Král" }),
    )

    expect(screen.getByRole("button", { name: "Schválit žádost: Jakub Král" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Schválit žádost: Petr Holub" })).toBeEnabled()

    // a second row while the first is on its way: the first stays locked (review #318, 2nd round)
    await userEvent.click(screen.getByRole("button", { name: "Schválit žádost: Petr Holub" }))

    expect(screen.getByRole("button", { name: "Schválit žádost: Jakub Král" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Zamítnout žádost: Jakub Král" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Schválit žádost: Petr Holub" })).toBeDisabled()

    finishPetr()
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Schválit žádost: Petr Holub" })).toBeEnabled(),
    )
    expect(screen.getByRole("button", { name: "Schválit žádost: Jakub Král" })).toBeDisabled()
    finishJakub()
  })

  it("rejecting the last request closes the dialog and leaves the focus on the list, not <body> (review #318)", async () => {
    const onlyPetr = { ...members, requests: [members.requests[1]!] }
    api.get
      .mockReturnValueOnce({ json: () => Promise.resolve(onlyPetr) })
      .mockReturnValue({ json: () => Promise.resolve({ ...members, requests: [] }) })
    await renderManagement()

    await userEvent.click(
      await screen.findByRole("button", { name: "Zamítnout žádost: Petr Holub" }),
    )
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Zamítnout" }),
    )

    expect(await screen.findByText("Žádné žádosti o členství teď nečekají.")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
    // a named place, so a screen reader says where it is (review #318, 2nd round)
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Žádosti o členství" }))
    expect(document.activeElement).toContainElement(
      screen.getByText("Žádné žádosti o členství teď nečekají."),
    )
  })

  it("no requests: one sentence instead of an empty list", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve({ ...members, requests: [] }) })
    await renderManagement()

    expect(await screen.findByText("Žádné žádosti o členství teď nečekají.")).toBeInTheDocument()
  })

  it("nothing waiting: a phone opens on the members, not an empty „Žádosti (0)“ (QA-A287)", async () => {
    api.get.mockReturnValue({ json: () => Promise.resolve({ ...members, requests: [] }) })
    await renderManagement()

    expect(await screen.findByRole("tab", { name: "Členové (2)" })).toHaveAttribute(
      "aria-selected",
      "true",
    )
  })

  it("the name of each applicant and member leads to their public profile (#289)", async () => {
    await renderManagement()

    expect(await screen.findByRole("link", { name: "Jakub Král" })).toHaveAttribute(
      "href",
      "/uzivatele/u-jakub",
    )
    expect(screen.getByRole("link", { name: "Petr Holub" })).toHaveAttribute(
      "href",
      "/uzivatele/u-petr",
    )
    expect(screen.getByRole("link", { name: "Tomáš Dvořák" })).toHaveAttribute(
      "href",
      "/uzivatele/u-tomas",
    )
    expect(screen.getByRole("link", { name: "Ondřej Procházka" })).toHaveAttribute(
      "href",
      "/uzivatele/u-ondrej",
    )
  })

  it("an open rejection stays open when the window crosses 768 px, both ways (#316)", async () => {
    const resize = stubResizableWindow(true)
    await renderManagement()

    await userEvent.click(
      await screen.findByRole("button", { name: "Zamítnout žádost: Petr Holub" }),
    )
    expect(screen.getByRole("dialog", { name: "Zamítnout žádost?" })).toBeInTheDocument()

    resize(false)
    expect(screen.getByRole("dialog", { name: "Zamítnout žádost?" })).toBeInTheDocument()
    resize(true)
    expect(screen.getByRole("dialog", { name: "Zamítnout žádost?" })).toBeInTheDocument()
  })

  it("an admin alone with no requests sees the members and what comes next, no tabs (#371)", async () => {
    api.get.mockReturnValue({
      json: () => Promise.resolve({ requests: [], members: members.members.slice(0, 1) }),
    })
    await renderManagement(<p>Jak to půjde dál</p>)

    expect(await screen.findByRole("heading", { name: "Členové (1)" })).toBeInTheDocument()
    expect(screen.getByText("Jak to půjde dál")).toBeInTheDocument()
    expect(screen.queryByRole("tab")).not.toBeInTheDocument()
  })

  it("rejecting the last request of an admin alone keeps the list: the dialog closes and the focus comes back (#371, review #318)", async () => {
    const onlyAdmin = members.members.slice(0, 1)
    api.get.mockReturnValue({
      json: () => Promise.resolve({ requests: members.requests.slice(1), members: onlyAdmin }),
    })
    await renderManagement(<p>Jak to půjde dál</p>)

    await userEvent.click(
      await screen.findByRole("button", { name: "Zamítnout žádost: Petr Holub" }),
    )
    // after the rejection the list comes back empty: the admin is alone now
    api.get.mockReturnValue({
      json: () => Promise.resolve({ requests: [], members: onlyAdmin }),
    })
    const dialog = screen.getByRole("dialog", { name: "Zamítnout žádost?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Zamítnout" }))

    expect(await screen.findByText("Jak to půjde dál")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    // the requests list stays mounted, so the focus has somewhere to come back to
    expect(screen.getByRole("region", { name: "Žádosti o členství" })).toHaveFocus()
  })

  it("a request arriving later to an admin alone stays listed after it is decided (review #382)", async () => {
    const onlyAdmin = members.members.slice(0, 1)
    api.get.mockReturnValue({ json: () => Promise.resolve({ requests: [], members: onlyAdmin }) })
    const client = new QueryClient()
    await renderManagement(<p>Jak to půjde dál</p>, client)
    expect(await screen.findByText("Jak to půjde dál")).toBeInTheDocument()

    // back from another tab: the data load again and a request has come in meanwhile
    api.get.mockReturnValue({
      json: () => Promise.resolve({ requests: members.requests.slice(1), members: onlyAdmin }),
    })
    await act(() => client.invalidateQueries())
    await userEvent.click(
      await screen.findByRole("button", { name: "Zamítnout žádost: Petr Holub" }),
    )
    api.get.mockReturnValue({ json: () => Promise.resolve({ requests: [], members: onlyAdmin }) })
    const dialog = screen.getByRole("dialog", { name: "Zamítnout žádost?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Zamítnout" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    const list = screen.getByRole("region", { name: "Žádosti o členství" })
    expect(list).toHaveFocus()
    // the list it came back to stays on the page
    expect(list.closest("[data-slot=tabs-content]")).not.toHaveClass("hidden")
  })

  it("with requests, the next step waits for them instead (#371)", async () => {
    await renderManagement(<p>Jak to půjde dál</p>)

    expect(await screen.findByRole("tab", { name: "Žádosti (2)" })).toBeInTheDocument()
    expect(screen.queryByText("Jak to půjde dál")).not.toBeInTheDocument()
  })
})

describe("joinCountSentence (review #704)", () => {
  it.each([
    [1, "Do skupiny se přidá 1 člověk."],
    [3, "Do skupiny se přidají 3 lidé."],
    [5, "Do skupiny se přidá 5 lidí."],
  ])("%i", (count, sentence) => {
    expect(joinCountSentence(count)).toBe(sentence)
  })
})
