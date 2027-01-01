import { QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query"
import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type * as ApiClient from "@/lib/api-client"
import { NOTIFICATIONS_ROOT } from "@/lib/query-roots"
import { renderWithRouter } from "@/test/renderWithRouter"
import { stubResizableWindow } from "@/test/stubResizableWindow"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"

import { GroupManagement } from "./GroupManagement"

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api,
}))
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

const group: GroupDetail = {
  id: "g-florbal",
  name: "Florbal Praha 9",
  type: "closed",
  activity: {
    id: "a-florbal",
    slug: "florbal",
    name: "Florbal",
    category: { id: "c1", slug: "tymove-sporty", name: "Týmové sporty", icon: "ball" },
  },
  locality: { id: "l1", slug: "praha-9", name: "Praha 9" },
  memberCount: 2,
  description: null,
  status: "active",
  admins: [],
  viewerMembership: { role: "admin", status: "active" },
}

const renderManagement = (
  patch: Partial<GroupDetail> = {},
  queryClient: QueryClient = new QueryClient(),
) =>
  renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <GroupManagement
        group={{ ...group, ...patch }}
        viewerId="u-tomas"
        onDeactivated={vi.fn()}
      />
    </QueryClientProvider>,
  )

/** The lists of the group, each answer in turn, the last one for good. */
const answerLists = (...answers: unknown[]) => {
  lists = answers
}
let lists: unknown[] = []
const listRequests = () => api.get.mock.calls.filter(([path]) => path === MEMBERS_PATH).length
const MEMBERS_PATH = "groups/g-florbal/members"

const openMember = async (name: string, action: string) => {
  await userEvent.click(await screen.findByRole("button", { name: `Možnosti: ${name}` }))
  await userEvent.click(
    within(await screen.findByRole("dialog", { name })).getByRole("button", { name: action }),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

beforeEach(() => {
  vi.clearAllMocks()
  answerLists(members)
  api.get.mockReset().mockImplementation((path: string) => ({
    json: () =>
      Promise.resolve(
        path === MEMBERS_PATH
          ? lists.length > 1
            ? lists.shift()
            : lists[0]
          : { announcements: [], total: 0, remainingToday: 10 },
      ),
  }))
  api.post.mockReset().mockResolvedValue(undefined)
})

describe("GroupManagement", () => {
  describe("handing the group over (#466)", () => {
    it("from the settings, the only member is picked already", async () => {
      const user = userEvent.setup()
      await renderManagement()

      await user.click(await screen.findByRole("button", { name: "Předat správcovství" }))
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
      expect(listRequests()).toBe(1)
    })

    const filip = { ...members.members[1], userId: "u-filip", nickname: "Filip Pokorný" }

    it("„Ponechat“ in the settings' one goes back to its button", async () => {
      await renderManagement()
      const button = await screen.findByRole("button", { name: "Předat správcovství" })
      await userEvent.click(button)

      await userEvent.click(await screen.findByRole("button", { name: "Ponechat" }))

      expect(api.post).not.toHaveBeenCalled()
      await waitFor(() => expect(button).toHaveFocus())
    })

    it("with more members it asks to whom, the admins aren't offered", async () => {
      const user = userEvent.setup()
      answerLists({ ...members, members: [...members.members, filip] })
      await renderManagement()

      await user.click(await screen.findByRole("button", { name: "Předat správcovství" }))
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

    it("from a member's window it is them, and „Ponechat“ goes back to their row", async () => {
      answerLists({ ...members, members: [...members.members, filip] })
      await renderManagement()

      await openMember("Filip Pokorný", "Předat správcovství")
      const dialog = await screen.findByRole("dialog", { name: "Předat správcovství?" })
      expect(within(dialog).queryByRole("radiogroup")).not.toBeInTheDocument()
      expect(dialog).toHaveTextContent("Filip Pokorný bude správce skupiny")

      await userEvent.click(within(dialog).getByRole("button", { name: "Ponechat" }))

      expect(api.post).not.toHaveBeenCalled()
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Možnosti: Filip Pokorný" })).toHaveFocus(),
      )
    })

    it("nobody to hand it over to: it isn't offered", async () => {
      answerLists({ requests: [], members: members.members.slice(0, 1) })
      await renderManagement()

      await screen.findByRole("heading", { name: "Členové (1)" })
      expect(screen.queryByRole("button", { name: "Předat správcovství" })).not.toBeInTheDocument()
    })
  })

  describe("members (#63)", () => {
    it("oneself can't be opened, another admin has only the profile", async () => {
      answerLists({
        ...members,
        members: [
          ...members.members,
          { ...members.members[0], userId: "u-eva", nickname: "Eva Malá" },
        ],
      })
      await renderManagement()

      expect(await screen.findByText("Správce skupiny (ty)")).toBeInTheDocument()
      expect(
        screen.queryByRole("button", { name: "Možnosti: Tomáš Dvořák" }),
      ).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole("button", { name: "Možnosti: Eva Malá" }))
      const dialog = await screen.findByRole("dialog", { name: "Eva Malá" })
      expect(within(dialog).getByRole("link", { name: "Zobrazit profil" })).toHaveAttribute(
        "href",
        "/uzivatele/u-eva",
      )
      expect(within(dialog).queryByRole("button", { name: /Odebrat|Zablokovat|Předat/ })).toBeNull()
    })

    it("closing a member's window gives the focus back to the row, also after an action before", async () => {
      await renderManagement()
      await openMember("Ondřej Procházka", "Odebrat ze skupiny")
      await userEvent.click(await screen.findByRole("button", { name: "Ponechat" }))
      const row = screen.getByRole("button", { name: "Možnosti: Ondřej Procházka" })
      await waitFor(() => expect(row).toHaveFocus())
      expect(api.post).not.toHaveBeenCalled()

      await userEvent.click(row)
      await screen.findByRole("dialog", { name: "Ondřej Procházka" })
      await userEvent.keyboard("{Escape}")

      await waitFor(() => expect(row).toHaveFocus())
    })

    it("removes a member after confirming, says what follows, and the focus stays on the page", async () => {
      answerLists(members, { ...members, members: members.members.slice(0, 1) })
      await renderManagement()

      await openMember("Ondřej Procházka", "Odebrat ze skupiny")
      const dialog = await screen.findByRole("dialog", { name: "Odebrat ze skupiny?" })
      expect(dialog).toHaveTextContent(
        "Ondřej Procházka přestane být členem skupiny a přijde o místa na nadcházejících akcích jen pro členy.",
      )
      expect(dialog).toHaveTextContent("Přihlášky na veřejné akce skupiny zůstanou.")
      expect(api.post).not.toHaveBeenCalled()

      await userEvent.click(within(dialog).getByRole("button", { name: "Odebrat" }))

      await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith("groups/g-florbal/members/u-ondrej/remove"),
      )
      await waitFor(() =>
        expect(screen.getByRole("heading", { name: "Členové (1)" })).toHaveFocus(),
      )
    })

    it("removing from a group that recruits nobody doesn't promise a way back (QA-A099)", async () => {
      await renderManagement({ recruitingPaused: true })

      await openMember("Ondřej Procházka", "Odebrat ze skupiny")

      const dialog = await screen.findByRole("dialog", { name: "Odebrat ze skupiny?" })
      expect(dialog).toHaveTextContent(
        "Vrátit se může na pozvánku od správce, nebo až nábor zase zapneš.",
      )
      expect(dialog).not.toHaveTextContent("kdokoli jiný")
    })

    it("blocking a member says they lose every event of the group and can't come back", async () => {
      await renderManagement()

      await openMember("Ondřej Procházka", "Zablokovat")

      const dialog = await screen.findByRole("dialog", { name: "Zablokovat ve skupině?" })
      expect(dialog).toHaveTextContent("přijde o místa na všech nadcházejících akcích skupiny")
      expect(dialog).toHaveTextContent("Blokaci můžeš kdykoli zrušit v seznamu Zablokovaní.")
      await userEvent.click(within(dialog).getByRole("button", { name: "Zablokovat" }))

      await waitFor(() =>
        expect(api.post).toHaveBeenCalledWith("groups/g-florbal/members/u-ondrej/block"),
      )
    })

    it("says who came through an invite nobody approved (#352)", async () => {
      answerLists({
        ...members,
        members: [
          members.members[0],
          { ...members.members[1], joinedVia: "link" },
          { ...members.members[1], userId: "u-eva", nickname: "Eva Malá", joinedVia: "email" },
        ],
      })
      await renderManagement()

      expect(await screen.findByText("Člen skupiny · přes odkaz")).toBeInTheDocument()
      expect(screen.getByText("Člen skupiny · přes e-mail")).toBeInTheDocument()
    })

    it("lists the blocked with „Odblokovat“, one tap, no dialog", async () => {
      answerLists({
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
      })
      await renderManagement()

      expect(await screen.findByRole("heading", { name: "Zablokovaní (1)" })).toBeInTheDocument()
      expect(screen.getByText(/^Blokace od 30\. 11\./)).toBeInTheDocument()
      await userEvent.click(screen.getByRole("button", { name: "Odblokovat: Karel Novák" }))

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
  })

  describe("requests one by one", () => {
    const onlyPetr = { ...members, requests: members.requests.slice(1) }
    const nobodyAsks = { ...members, requests: [] }
    const card = () => screen.getByRole("heading", { level: 3 })

    it("shows the first one whole, with the message in quotes (#175), and the next in a row", async () => {
      await renderManagement()

      expect(await screen.findByRole("heading", { name: "Žádosti (2)" })).toBeInTheDocument()
      expect(card()).toHaveTextContent("Jakub Král")
      expect(screen.getByText("Žádost 1 ze 2")).toBeInTheDocument()
      expect(screen.getByText("Chce do skupiny od 21. 10.")).toBeInTheDocument()
      expect(
        screen.getByText(
          "„Ahoj, v Pardubicích jsem hrál krajskou ligu v obraně. Rád bych se přidal.“",
        ),
      ).toBeInTheDocument()
      expect(screen.getByRole("link", { name: "Zobrazit profil: Jakub Král" })).toHaveAttribute(
        "href",
        "/uzivatele/u-jakub",
      )
      expect(screen.getByText("Další na řadě · žádost z 22. 10.")).toBeInTheDocument()
      expect(
        screen.queryByRole("button", { name: "Schválit žádost: Petr Holub" }),
      ).not.toBeInTheDocument()
    })

    it("a tap on the next one puts it on top, with the focus", async () => {
      await renderManagement()

      await userEvent.click(
        await screen.findByRole("button", { name: "Zobrazit žádost: Petr Holub" }),
      )

      expect(card()).toHaveTextContent("Petr Holub")
      expect(card()).toHaveFocus()
      expect(screen.getByText("Další na řadě · žádost z 21. 10.")).toBeInTheDocument()
    })

    it("approving is one click; the next one comes with the focus and says what happened", async () => {
      answerLists(members, onlyPetr)
      await renderManagement()

      await userEvent.click(
        await screen.findByRole("button", { name: "Schválit žádost: Jakub Král" }),
      )

      expect(api.post).toHaveBeenCalledExactlyOnceWith("groups/g-florbal/requests/u-jakub/approve")
      await waitFor(() => expect(card()).toHaveTextContent("Petr Holub"))
      expect(card()).toHaveFocus()
      expect(card()).toHaveAccessibleDescription("Schváleno: Jakub Král")
      // the only one left: nothing to count and nothing to approve at once
      expect(screen.queryByText(/^Žádost 1/)).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Schválit všechny" })).not.toBeInTheDocument()
    })

    it("each approval is announced as its own, also when the rest of the page loads slower", async () => {
      const third = { ...members.requests[1]!, userId: "u-cyril", nickname: "Cyril Novák" }
      const [jakub, petr] = members.requests
      answerLists(
        { ...members, requests: [jakub, petr, third] },
        { ...members, requests: [petr, third] },
        { ...members, requests: [third] },
      )
      const queryClient = new QueryClient()
      await renderManagement({}, queryClient)
      await screen.findByRole("heading", { name: "Žádosti (3)" })
      // the bell, refetched with every decision, answers later than the members
      const bell = new QueryObserver(queryClient, {
        queryKey: [...NOTIFICATIONS_ROOT, "unread", "u-tomas"],
        queryFn: () => new Promise((resolve) => setTimeout(() => resolve(0), 100)),
      })
      const leaveBell = bell.subscribe(vi.fn())

      await userEvent.click(screen.getByRole("button", { name: "Schválit žádost: Jakub Král" }))
      await waitFor(() => expect(card()).toHaveTextContent("Petr Holub"))
      expect(card()).toHaveFocus()
      expect(card()).toHaveAccessibleDescription("Schváleno: Jakub Král")

      await userEvent.click(screen.getByRole("button", { name: "Schválit žádost: Petr Holub" }))
      await waitFor(() => expect(card()).toHaveTextContent("Cyril Novák"))
      expect(card()).toHaveAccessibleDescription("Schváleno: Petr Holub")
      leaveBell()
    })

    it("a request another admin decided meanwhile doesn't take the focus with it", async () => {
      answerLists(members, onlyPetr)
      const queryClient = new QueryClient()
      await renderManagement({}, queryClient)
      const approve = await screen.findByRole("button", { name: "Schválit žádost: Jakub Král" })
      act(() => approve.focus())

      await act(() => queryClient.invalidateQueries())

      await waitFor(() => expect(card()).toHaveTextContent("Petr Holub"))
      expect(card()).toHaveFocus()
      expect(card()).not.toHaveAccessibleDescription()
    })

    it("after the last one the section is gone and the focus goes to the members", async () => {
      answerLists(onlyPetr, nobodyAsks)
      await renderManagement()

      await userEvent.click(
        await screen.findByRole("button", { name: "Schválit žádost: Petr Holub" }),
      )

      await waitFor(() =>
        expect(screen.queryByRole("heading", { name: /Žádosti/ })).not.toBeInTheDocument(),
      )
      expect(screen.getByRole("heading", { name: "Členové (2)" })).toHaveFocus()
    })

    it("an approval that fails says why, and the request stays with the focus", async () => {
      api.post.mockRejectedValueOnce(new Error("Žádost už vyřídil jiný správce."))
      await renderManagement()

      await userEvent.click(
        await screen.findByRole("button", { name: "Schválit žádost: Jakub Král" }),
      )

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith("Žádost už vyřídil jiný správce."),
      )
      await waitFor(() => expect(card()).toHaveFocus())
      expect(card()).toHaveTextContent("Jakub Král")
      expect(screen.getByRole("button", { name: "Schválit žádost: Jakub Král" })).toBeEnabled()
    })

    it("deciding one leaves the others usable (review #318)", async () => {
      let finishJakub!: () => void
      api.post.mockReturnValueOnce(new Promise<void>((resolve) => (finishJakub = resolve)))
      await renderManagement()

      await userEvent.click(
        await screen.findByRole("button", { name: "Schválit žádost: Jakub Král" }),
      )
      expect(screen.getByRole("button", { name: "Schválit žádost: Jakub Král" })).toBeDisabled()
      expect(screen.getByRole("button", { name: "Zamítnout žádost: Jakub Král" })).toBeDisabled()

      await userEvent.click(screen.getByRole("button", { name: "Zobrazit žádost: Petr Holub" }))

      expect(screen.getByRole("button", { name: "Schválit žádost: Petr Holub" })).toBeEnabled()
      finishJakub()
      // done with someone else's card on top: the focus stays where the admin is
      await waitFor(() => expect(toast.success).toHaveBeenCalled())
      expect(card()).toHaveTextContent("Petr Holub")
      expect(card()).toHaveFocus()
    })

    it("rejecting asks first and says what the applicant will see (#304)", async () => {
      await renderManagement()

      const reject = await screen.findByRole("button", { name: "Zamítnout žádost: Jakub Král" })
      await userEvent.click(reject)
      const dialog = screen.getByRole("dialog", { name: "Zamítnout žádost?" })
      expect(dialog).toHaveAccessibleDescription(
        "Jakub Král uvidí na stránce skupiny zase „Požádat o členství“ a může požádat znovu.",
      )

      await userEvent.click(within(dialog).getByRole("button", { name: "Zpět" }))

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
      expect(api.post).not.toHaveBeenCalled()
      await waitFor(() => expect(reject).toHaveFocus())
    })

    it("rejecting goes on to the next one", async () => {
      answerLists(members, onlyPetr)
      await renderManagement()

      await userEvent.click(
        await screen.findByRole("button", { name: "Zamítnout žádost: Jakub Král" }),
      )
      await userEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", { name: "Zamítnout" }),
      )

      expect(api.post).toHaveBeenCalledExactlyOnceWith("groups/g-florbal/requests/u-jakub/reject")
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
      await waitFor(() => expect(card()).toHaveFocus())
      expect(card()).toHaveTextContent("Petr Holub")
    })

    it("rejecting the last one closes the window and the focus goes to the members (review #318)", async () => {
      answerLists(onlyPetr, nobodyAsks)
      await renderManagement()

      await userEvent.click(
        await screen.findByRole("button", { name: "Zamítnout žádost: Petr Holub" }),
      )
      await userEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", { name: "Zamítnout" }),
      )

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
      await waitFor(() =>
        expect(screen.getByRole("heading", { name: "Členové (2)" })).toHaveFocus(),
      )
    })

    it("a rejection that fails keeps the window open to try again", async () => {
      api.post.mockRejectedValueOnce(new Error("Žádost už vyřídil jiný správce."))
      await renderManagement()

      await userEvent.click(
        await screen.findByRole("button", { name: "Zamítnout žádost: Jakub Král" }),
      )
      await userEvent.click(
        within(screen.getByRole("dialog")).getByRole("button", { name: "Zamítnout" }),
      )

      await waitFor(() => expect(toast.error).toHaveBeenCalled())
      expect(screen.getByRole("dialog", { name: "Zamítnout žádost?" })).toBeInTheDocument()
    })

    it("the checkbox blocks as well, says what that does, and starts unticked next time", async () => {
      await renderManagement()
      const open = async () =>
        userEvent.click(await screen.findByRole("button", { name: "Zamítnout žádost: Jakub Král" }))

      await open()
      // not on the checkbox: a stray space would block
      expect(screen.getByRole("button", { name: "Zpět" })).toHaveFocus()
      await userEvent.click(
        screen.getByRole("checkbox", { name: "Zablokovat, ať už žádost poslat nemůže" }),
      )
      const dialog = screen.getByRole("dialog", { name: "Zamítnout a zablokovat?" })
      expect(dialog).toHaveTextContent("Jakub Král už nemůže požádat znovu")
      await userEvent.click(within(dialog).getByRole("button", { name: "Zpět" }))
      await open()
      expect(screen.getByRole("checkbox")).not.toBeChecked()

      await userEvent.click(screen.getByRole("checkbox"))
      await userEvent.click(screen.getByRole("button", { name: "Zablokovat" }))

      await waitFor(() =>
        expect(api.post).toHaveBeenCalledExactlyOnceWith("groups/g-florbal/members/u-jakub/block"),
      )
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Zablokováno: Jakub Král"))
    })

    it("an open rejection stays open when the window crosses 768 px, both ways (#316)", async () => {
      const resize = stubResizableWindow(true)
      await renderManagement()
      await userEvent.click(
        await screen.findByRole("button", { name: "Zamítnout žádost: Jakub Král" }),
      )

      resize(false)
      expect(screen.getByRole("dialog", { name: "Zamítnout žádost?" })).toBeInTheDocument()
      resize(true)
      expect(screen.getByRole("dialog", { name: "Zamítnout žádost?" })).toBeInTheDocument()
    })

    describe("„Schválit všechny“ (QA-A046)", () => {
      const approveAll = async () => {
        await userEvent.click(await screen.findByRole("button", { name: "Schválit všechny" }))
        const dialog = await screen.findByRole("dialog", { name: "Schválit všechny žádosti?" })
        expect(dialog).toHaveTextContent("Do skupiny se přidají 2 lidé.")
        await userEvent.click(within(dialog).getByRole("button", { name: "Schválit všechny" }))
        return dialog
      }

      it("stays open while the list reloads, nobody goes out twice, then the members (review #704)", async () => {
        // each approval reloads the list: Jakub is gone from it before Petr's approval is through
        answerLists(members, onlyPetr, nobodyAsks)
        let finishPetr!: () => void
        api.post
          .mockResolvedValueOnce(undefined)
          .mockReturnValueOnce(new Promise<void>((resolve) => (finishPetr = resolve)))
        await renderManagement()

        const dialog = await approveAll()

        await waitFor(() => expect(screen.queryByText("Jakub Král")).not.toBeInTheDocument())
        await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
        expect(dialog).toBeInTheDocument()
        expect(
          screen.getByRole("button", { name: "Schválit žádost: Petr Holub", hidden: true }),
        ).toBeDisabled()

        finishPetr()
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Schváleno žádostí: 2"))
        expect(api.post).toHaveBeenCalledWith("groups/g-florbal/requests/u-jakub/approve")
        expect(api.post).toHaveBeenCalledWith("groups/g-florbal/requests/u-petr/approve")
        expect(api.post).toHaveBeenCalledTimes(2)
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
        await waitFor(() =>
          expect(screen.getByRole("heading", { name: "Členové (2)" })).toHaveFocus(),
        )
      })

      it("that doesn't get through says why, as one „Schválit“ does (review #704)", async () => {
        api.post
          .mockResolvedValueOnce(undefined)
          .mockRejectedValueOnce(new Error("Žádost už je vyřízená"))
        await renderManagement()

        await approveAll()

        await waitFor(() =>
          expect(toast.error).toHaveBeenCalledWith("Schváleno 1 z 2. Žádost už je vyřízená"),
        )
        expect(toast.success).not.toHaveBeenCalled()
      })
    })
  })

  describe("everyday actions", () => {
    it("invite, write to the members, found an event", async () => {
      await renderManagement()
      const actions = await screen.findByRole("region", { name: "Skupina a její akce" })

      expect(within(actions).getByRole("button", { name: "Pozvat do skupiny" })).toBeInTheDocument()
      expect(within(actions).getByRole("button", { name: "Napsat členům" })).toBeInTheDocument()
      expect(within(actions).getByRole("link", { name: "Založit akci skupiny" })).toHaveAttribute(
        "href",
        "/skupiny/g-florbal/akce/nova",
      )
    })

    it("an admin alone has nobody to write to and sees how people get here (#371)", async () => {
      answerLists({ requests: [], members: members.members.slice(0, 1) })
      await renderManagement({ memberCount: 1 })

      expect(
        await screen.findByRole("region", { name: "Ve skupině jsi zatím jen ty" }),
      ).toHaveTextContent("Neveřejná skupina: každá žádost o členství se objeví tady")
      expect(screen.queryByRole("button", { name: "Napsat členům" })).not.toBeInTheDocument()
      expect(screen.queryByRole("heading", { name: /Žádosti/ })).not.toBeInTheDocument()
    })

    it("while recruiting is paused it says so instead (#606)", async () => {
      answerLists({ requests: [], members: members.members.slice(0, 1) })
      await renderManagement({ recruitingPaused: true })

      expect(await screen.findByText(/^Nábor je zastavený/)).toBeInTheDocument()
      expect(screen.queryByText("Ve skupině jsi zatím jen ty")).not.toBeInTheDocument()
    })
  })

  it("the lists that don't load leave the actions and the settings", async () => {
    api.get.mockReturnValue({ json: () => Promise.reject(new Error("offline")) })
    await renderWithRouter(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <GroupManagement
          group={group}
          viewerId="u-tomas"
          onDeactivated={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(await screen.findByText("Členy a žádosti se nepodařilo načíst")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Pozvat do skupiny" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Deaktivovat skupinu" })).toBeInTheDocument()
  })
})
