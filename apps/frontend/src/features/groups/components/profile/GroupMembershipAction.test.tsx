import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { HTTPError } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"
import { NOTIFICATIONS_ROOT } from "@/lib/query-roots"
import { renderWithRouter } from "@/test/renderWithRouter"

import type { GroupDetail, Membership } from "@/features/groups/api/groupSchemas"
import { groupKeys } from "@/features/groups/api/groupsQueryOptions"

import { GroupMembershipAction } from "./GroupMembershipAction"

const { api } = vi.hoisted(() => ({
  api: { post: vi.fn(() => Promise.resolve()), get: vi.fn() },
}))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api,
}))

const group: GroupDetail = {
  id: "g-florbal",
  name: "Florbal Praha 9 – pokročilí",
  type: "closed",
  activity: {
    id: "a-florbal",
    slug: "florbal",
    name: "Florbal",
    category: { id: "c-tymove-sporty", slug: "tymove-sporty", name: "Týmové sporty", icon: "ball" },
  },
  locality: { id: "l-praha-9", slug: "praha-9", name: "Praha 9" },
  memberCount: 5,
  description: null,
  status: "active",
  admins: [{ id: "u-tomas", nickname: "Tomáš Dvořák", fullName: null }],
  viewerMembership: null,
}

const render = (
  overrides: Partial<GroupDetail> = {},
  { isSignedIn = true, inviteCode }: { isSignedIn?: boolean; inviteCode?: string } = {},
) =>
  renderWithRouter(
    withQueryClient(
      <GroupMembershipAction
        group={{ ...group, ...overrides }}
        isSignedIn={isSignedIn}
        signInFrom="/skupiny/g-florbal"
        inviteCode={inviteCode}
      />,
    ),
  )

const withQueryClient = (ui: ReactElement) => (
  <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>
)

const as = (membership: Membership) => ({ viewerMembership: membership })

beforeEach(() => {
  api.post.mockClear()
})

describe("GroupMembershipAction", () => {
  it("a visitor goes to sign in and comes back", async () => {
    await render({ type: "public" }, { isSignedIn: false })
    expect(screen.getByRole("link", { name: "Přidat se" })).toHaveAttribute(
      "href",
      "/login?from=%2Fskupiny%2Fg-florbal",
    )
    expect(screen.getByText("Po přihlášení nebo registraci tě vrátíme sem.")).toBeInTheDocument()
  })

  it("a visitor of a closed group is offered the request, not membership (QA-A012)", async () => {
    await render({ type: "closed" }, { isSignedIn: false })
    expect(screen.getByRole("link", { name: "Požádat o členství" })).toHaveAttribute(
      "href",
      "/login?from=%2Fskupiny%2Fg-florbal",
    )
    expect(
      screen.getByText("Správce žádost schválí. Po přihlášení tě vrátíme sem."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Přidat se" })).not.toBeInTheDocument()
  })

  it.each([
    ["a visitor", false, "public"],
    ["a signed-in non-member", true, "public"],
    ["a signed-in non-member of a closed group", true, "closed"],
  ] as const)("paused recruiting (#606): %s gets no way in", async (_, isSignedIn, type) => {
    await render({ type, recruitingPaused: true }, { isSignedIn })
    expect(screen.getByText("Skupina teď nenabírá nové členy")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Přidat se" })).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: /Přidat se|Požádat o členství/ }),
    ).not.toBeInTheDocument()
  })

  it("paused recruiting (#606): a waiting request stays and can be withdrawn", async () => {
    await render({ recruitingPaused: true, ...as({ role: "member", status: "pending" }) })
    expect(screen.getByRole("button", { name: "Stáhnout žádost" })).toBeEnabled()
    expect(screen.queryByText("Skupina teď nenabírá nové členy")).not.toBeInTheDocument()
  })

  it("a public group: „Přidat se“", async () => {
    await render({ type: "public" })
    expect(screen.getByRole("button", { name: "Přidat se" })).toBeEnabled()
    expect(screen.queryByText("Správce žádost schválí nebo zamítne.")).not.toBeInTheDocument()
  })

  it("a closed group: „Požádat o členství“ and who decides", async () => {
    await render()
    expect(screen.getByRole("button", { name: "Požádat o členství" })).toBeEnabled()
    expect(screen.getByText("Správce žádost schválí nebo zamítne.")).toBeInTheDocument()
  })

  it("a public group joins at once, with no dialog and no message", async () => {
    api.post.mockReturnValueOnce({ json: () => Promise.resolve({ status: "active" }) } as never)
    await render({ type: "public" })

    await userEvent.click(screen.getByRole("button", { name: "Přidat se" }))

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith("groups/g-florbal/join", { json: {} })
  })

  it("asking a closed group opens the dialog and sends the message, trimmed (A-08a, #175)", async () => {
    api.post.mockReturnValueOnce({ json: () => Promise.resolve({ status: "pending" }) } as never)
    await render()

    await userEvent.click(screen.getByRole("button", { name: "Požádat o členství" }))
    const dialog = await screen.findByRole("dialog", { name: "Požádat o členství?" })
    expect(dialog).toHaveTextContent(
      "Florbal Praha 9 – pokročilí. Správce žádost schválí nebo zamítne, do té doby ji můžeš stáhnout.",
    )
    expect(api.post).not.toHaveBeenCalled()
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Zpráva pro správce (nepovinné)" }),
      "  Hrál jsem krajskou ligu.\n",
    )
    await userEvent.click(within(dialog).getByRole("button", { name: "Poslat žádost" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("groups/g-florbal/join", {
        json: { message: "Hrál jsem krajskou ligu." },
      }),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("a request without a message sends none (#175)", async () => {
    api.post.mockReturnValueOnce({ json: () => Promise.resolve({ status: "pending" }) } as never)
    await render()

    await userEvent.click(screen.getByRole("button", { name: "Požádat o členství" }))
    const dialog = await screen.findByRole("dialog", { name: "Požádat o členství?" })
    await userEvent.type(within(dialog).getByRole("textbox"), "   ")
    await userEvent.click(within(dialog).getByRole("button", { name: "Poslat žádost" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("groups/g-florbal/join", { json: {} }),
    )
  })

  it("a message over 500 characters is not sent; the field says why (#175)", async () => {
    await render()

    await userEvent.click(screen.getByRole("button", { name: "Požádat o členství" }))
    const dialog = await screen.findByRole("dialog", { name: "Požádat o členství?" })
    await userEvent.click(within(dialog).getByRole("textbox"))
    await userEvent.paste("x".repeat(501))
    await userEvent.click(within(dialog).getByRole("button", { name: "Poslat žádost" }))

    expect(await within(dialog).findByText("Zpráva může mít nejvýš 500 znaků")).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it("a pending request waits for the named admin", async () => {
    await render(as({ role: "member", status: "pending" }))
    expect(screen.getByText("Žádost čeká na schválení")).toBeInTheDocument()
    // it replaces the request's button with no toast: a screen reader hears it (QA-A174)
    expect(screen.getByRole("status")).toHaveTextContent("Žádost čeká na schválení")
    expect(screen.getByText("Schválí nebo zamítne ji Tomáš Dvořák.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Stáhnout žádost" })).toBeEnabled()
  })

  it("withdrawing a request is confirmed first", async () => {
    await render(as({ role: "member", status: "pending" }))

    await userEvent.click(screen.getByRole("button", { name: "Stáhnout žádost" }))
    const dialog = await screen.findByRole("dialog", { name: "Stáhnout žádost o členství?" })
    expect(api.post).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole("button", { name: "Stáhnout žádost" }))
    expect(api.post).toHaveBeenCalledWith("groups/g-florbal/leave")
  })

  // #469: one row — the status, a quiet „Odejít“ and „Sdílet pozvánku“ as the primary
  it("a member shares an invite as the main action and can leave; the status is the band's (N1)", async () => {
    await render(as({ role: "member", status: "active" }))
    expect(screen.queryByText("Jsi členem")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Sdílet pozvánku" })).toBeEnabled()
    expect(screen.getByRole("button", { name: "Odejít ze skupiny" })).toBeEnabled()
    // the sentence about leaving is in the confirmation, not in the bar
    expect(screen.queryByText(/Odchodem se odhlásíš/)).not.toBeInTheDocument()
  })

  it("leaving is confirmed first and says that the places on members-only events go with it (#266)", async () => {
    await render(as({ role: "member", status: "active" }))

    await userEvent.click(screen.getByRole("button", { name: "Odejít ze skupiny" }))
    const dialog = await screen.findByRole("dialog", { name: "Odejít ze skupiny?" })
    expect(dialog).toHaveAccessibleDescription(
      "Odchodem se odhlásíš i z nadcházejících akcí skupiny jen pro členy a zruší se tvoje čekající žádosti na ně.",
    )
    expect(api.post).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole("button", { name: "Odejít ze skupiny" }))
    expect(api.post).toHaveBeenCalledWith("groups/g-florbal/leave")
  })

  it("leaving a group that recruits nobody says one can't come back yet (QA-A099)", async () => {
    await render({ recruitingPaused: true, ...as({ role: "member", status: "active" }) })

    await userEvent.click(screen.getByRole("button", { name: "Odejít ze skupiny" }))
    const dialog = await screen.findByRole("dialog", { name: "Odejít ze skupiny?" })
    expect(dialog).toHaveAccessibleDescription(
      /Skupina teď nenabírá, takže se vrátíš jen na pozvánku od správce, nebo až nábor zase otevře\.$/,
    )
  })

  it("„Zpět“ keeps the membership", async () => {
    await render(as({ role: "member", status: "active" }))

    await userEvent.click(screen.getByRole("button", { name: "Odejít ze skupiny" }))
    const dialog = await screen.findByRole("dialog", { name: "Odejít ze skupiny?" })
    await userEvent.click(within(dialog).getByRole("button", { name: "Zpět" }))

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(api.post).not.toHaveBeenCalled()
  })

  it("an admin goes to the management, or creates an event of the group (#70)", async () => {
    await render(as({ role: "admin", status: "active" }))
    expect(screen.getByRole("link", { name: "Spravovat skupinu" })).toHaveAttribute(
      "href",
      "/skupiny/g-florbal/sprava",
    )
    expect(screen.getByRole("link", { name: "Založit akci skupiny" })).toHaveAttribute(
      "href",
      "/skupiny/g-florbal/akce/nova",
    )
  })

  it("a regular member is not offered to create the group's events", async () => {
    await render(as({ role: "member", status: "active" }))
    expect(screen.queryByRole("link", { name: "Založit akci skupiny" })).not.toBeInTheDocument()
  })

  it("a deactivated group says so and offers nothing (#54)", async () => {
    await render({ status: "inactive" })
    expect(screen.getByText("Skupina už není aktivní")).toBeInTheDocument()
    expect(
      screen.getByText("Nejde se do ní přidat. Proběhlé akce zůstávají v historii."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it("a blocked user gets nothing (#63)", async () => {
    const { container } = await render(as({ role: "member", status: "blocked" }))
    expect(container).toBeEmptyDOMElement()
  })

  describe("with an admin's invite (#352)", () => {
    const CODE = "q3Zr1hXkE0bLw9yT2vNcAa"

    it("a visitor signs in on the way and comes back to the invite", async () => {
      await render({}, { isSignedIn: false, inviteCode: CODE })
      expect(screen.getByRole("link", { name: "Přidat se do skupiny" })).toHaveAttribute(
        "href",
        `/login?from=%2Fpozvanka-do-skupiny%2F${CODE}`,
      )
      expect(
        screen.getByText("Máš pozvánku od správce, přidáš se bez schvalování."),
      ).toBeInTheDocument()
    })

    it("a closed group joins at once, no request dialog", async () => {
      const user = userEvent.setup()
      api.post.mockReturnValueOnce({
        json: () => Promise.resolve({ groupId: "g-florbal", status: "active" }),
      } as never)
      await render({}, { inviteCode: CODE })

      await user.click(screen.getByRole("button", { name: "Přidat se do skupiny" }))

      expect(api.post).toHaveBeenCalledWith(`group-invites/${CODE}/accept`)
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })

    it("a waiting request gives way to the invite", async () => {
      await render(as({ role: "member", status: "pending" }), { inviteCode: CODE })
      expect(screen.getByRole("button", { name: "Přidat se do skupiny" })).toBeInTheDocument()
      expect(screen.queryByText("Žádost čeká na schválení")).not.toBeInTheDocument()
    })

    it("a code that leads nowhere leaves the usual request (review #631)", async () => {
      const request = new Request("http://localhost/api/group-invites/x")
      api.get.mockReturnValueOnce({
        json: () =>
          Promise.reject(new HTTPError(new Response(null, { status: 404 }), request, {} as never)),
      })
      await render({}, { inviteCode: CODE })

      expect(await screen.findByRole("button", { name: "Požádat o členství" })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Přidat se do skupiny" })).not.toBeInTheDocument()
    })

    it("a member stays a member", async () => {
      await render(as({ role: "member", status: "active" }), { inviteCode: CODE })
      expect(screen.getByRole("button", { name: "Odejít ze skupiny" })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Přidat se do skupiny" })).not.toBeInTheDocument()
    })

    it("a blocked user gets nothing, the invite doesn't undo a block (#63)", async () => {
      const { container } = await render(as({ role: "member", status: "blocked" }), {
        inviteCode: CODE,
      })
      expect(container).toBeEmptyDOMElement()
    })
  })
})

describe("GroupMembershipAction: the message outlives the button it came from", () => {
  /**
   * The page as it is: the change refetches the group, whose new state replaces the buttons, while
   * a slower query (the header's bell) still holds the mutation back.
   */
  function Page({ load, loadBell }: { load: () => GroupDetail; loadBell: () => Promise<null> }) {
    const { data } = useQuery({
      queryKey: groupKeys.detail(group.id),
      queryFn: () => Promise.resolve(load()),
    })
    const bell = useQuery({ queryKey: NOTIFICATIONS_ROOT, queryFn: loadBell })
    return data && bell.isSuccess ? (
      <GroupMembershipAction
        group={data}
        isSignedIn
        signInFrom="/skupiny/g-florbal"
      />
    ) : null
  }

  /** `finishBell` lets the slow refetch end; until then the mutation waits. */
  const setup = async (
    before: Partial<GroupDetail>,
    after: Partial<GroupDetail>,
    { error }: { error?: Error } = {},
  ) => {
    let current = { ...group, ...before }
    let finishBell!: () => void
    const slowBell = new Promise<null>((resolve) => {
      finishBell = () => resolve(null)
    })
    let isChanged = false
    api.post.mockImplementationOnce(() => {
      current = { ...group, ...after }
      isChanged = true
      const answer = error ? Promise.reject(error) : Promise.resolve()
      // as ky's: awaited as it is, or for its body
      return Object.assign(answer, { json: () => answer })
    })
    await renderWithRouter(
      withQueryClient(
        <Page
          load={() => current}
          loadBell={() => (isChanged ? slowBell : Promise.resolve(null))}
        />,
      ),
    )
    return { finishBell: () => finishBell() }
  }

  const confirm = async (name: string) => {
    await userEvent.click(await screen.findByRole("button", { name }))
    const dialog = await screen.findByRole("dialog")
    await userEvent.click(within(dialog).getByRole("button", { name }))
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("a withdrawn request is confirmed", async () => {
    const success = vi.spyOn(toast, "success")
    const { finishBell } = await setup(as({ role: "member", status: "pending" }), {})

    await confirm("Stáhnout žádost")
    await screen.findByRole("button", { name: "Požádat o členství" })
    finishBell()

    await waitFor(() => expect(success).toHaveBeenCalledWith("Žádost je stažená"))
  })

  it("joining a group that stopped recruiting meanwhile says why", async () => {
    const failure = vi.spyOn(toast, "error")
    const { finishBell } = await setup(
      { type: "public" },
      { type: "public", recruitingPaused: true },
      { error: new Error("Skupina teď nové členy nenabírá.") },
    )

    await userEvent.click(await screen.findByRole("button", { name: "Přidat se" }))
    await screen.findByText("Skupina teď nenabírá nové členy")
    finishBell()

    await waitFor(() => expect(failure).toHaveBeenCalledWith("Skupina teď nové členy nenabírá."))
  })

  it("leaving a group the admin removed them from meanwhile says why", async () => {
    const failure = vi.spyOn(toast, "error")
    const { finishBell } = await setup(
      as({ role: "member", status: "active" }),
      {},
      { error: new Error("Už nejsi člen.") },
    )

    await confirm("Odejít ze skupiny")
    await screen.findByRole("button", { name: "Požádat o členství" })
    finishBell()

    await waitFor(() => expect(failure).toHaveBeenCalledWith("Už nejsi člen."))
  })
})
