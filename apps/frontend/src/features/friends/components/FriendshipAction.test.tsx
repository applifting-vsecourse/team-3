import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { FriendshipState } from "@/features/friends/api/friendsSchemas"
import { FriendshipAction } from "@/features/friends/components/FriendshipAction"

const answer = (state: FriendshipState) => ({ json: () => Promise.resolve({ state }) })
const { api, toast } = vi.hoisted(() => ({
  api: { post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock("@/lib/api-client", () => ({ api }))
vi.mock("sonner", () => ({ toast }))

const show = (
  state: FriendshipState | null,
  onChanged = vi.fn().mockResolvedValue(undefined),
  onReport?: () => void,
) =>
  renderWithRouter(
    <QueryClientProvider client={new QueryClient()}>
      <FriendshipAction
        userId="petra"
        name="Petra Nováková"
        state={state}
        signInFrom="/uzivatele/petra"
        onChanged={onChanged}
        onReport={onReport}
      />
    </QueryClientProvider>,
  )

describe("FriendshipAction: an icon beside the name (N46, #596 › Přátelé, Figma B-07 · Stavy)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("a visitor signs in first and comes back to the profile", async () => {
    await show(null)

    expect(screen.getByRole("link", { name: "Přidat do přátel" })).toHaveAttribute(
      "href",
      "/login?from=%2Fuzivatele%2Fpetra",
    )
  })

  it("no friend: the icon sends a request at once, the toast says what follows", async () => {
    api.post.mockReturnValue(answer("outgoing"))
    const onChanged = vi.fn().mockResolvedValue(undefined)
    await show("none", onChanged, vi.fn())

    const icon = screen.getByRole("button", { name: "Přidat do přátel" })
    // an icon, no menu of one item: reporting stays at the profile's bottom then
    expect(icon).not.toHaveAttribute("aria-haspopup")
    expect(icon).toHaveTextContent("")
    await userEvent.click(icon)

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Žádost odeslána. Až ji přijme, uvidíš, kam chodí.",
      ),
    )
    expect(api.post).toHaveBeenCalledWith("friends/petra")
    expect(onChanged).toHaveBeenCalled()
  })

  it("they asked me meanwhile: the request becomes a friendship, and the toast says so", async () => {
    api.post.mockReturnValue(answer("friends"))
    await show("none")

    await userEvent.click(screen.getByRole("button", { name: "Přidat do přátel" }))

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Petra Nováková je teď mezi přáteli."),
    )
  })

  it("my request waits: the menu says so, cancels it and reports", async () => {
    api.delete.mockReturnValue(answer("none"))
    const onReport = vi.fn()
    await show("outgoing", undefined, onReport)

    expect(screen.queryByRole("button", { name: "Přidat do přátel" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Žádost odeslána – možnosti" }))
    expect(screen.getByText("Žádost odeslána")).toBeInTheDocument()
    expect(screen.getByRole("menuitem", { name: "Nahlásit uživatele" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("menuitem", { name: "Zrušit žádost" }))

    await waitFor(() =>
      expect(api.delete).toHaveBeenCalledWith("friends/petra", {
        searchParams: { intent: "cancel" },
      }),
    )
    expect(toast.success).toHaveBeenCalledWith("Žádost je zrušená.")
  })

  it("only one thing to do (no reporting, e.g. a superadmin): the icon does it, no menu", async () => {
    api.delete.mockReturnValue(answer("none"))
    await show("outgoing")

    await userEvent.click(screen.getByRole("button", { name: "Zrušit žádost" }))

    await waitFor(() =>
      expect(api.delete).toHaveBeenCalledWith("friends/petra", {
        searchParams: { intent: "cancel" },
      }),
    )
    expect(screen.queryByRole("menu")).not.toBeInTheDocument()
  })

  it("their request waits: accept or quietly reject in the menu, no „Přidat do přátel“", async () => {
    api.post.mockReturnValue(answer("friends"))
    api.patch.mockReturnValue(answer("none"))
    await show("incoming")

    const icon = screen.getByRole("button", { name: "Žádost o přátelství – možnosti" })
    await userEvent.click(icon)
    expect(screen.getByText("Posílá ti žádost o přátelství")).toBeInTheDocument()
    expect(screen.queryByRole("menuitem", { name: "Přidat do přátel" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("menuitem", { name: "Odmítnout" }))
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith("friends/petra", { json: { status: "rejected" } }),
    )
    expect(toast.success).toHaveBeenCalledWith("Žádost odmítnuta.")

    await userEvent.click(icon)
    await userEvent.click(screen.getByRole("menuitem", { name: "Přijmout žádost" }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("friends/petra", {
        searchParams: { intent: "accept" },
      }),
    )
  })

  it("friends: „Jste přátelé“ over the menu, removing asks first (B-07h), „Zpět“ keeps the friend", async () => {
    api.delete.mockReturnValue(answer("none"))
    const onReport = vi.fn()
    await show("friends", undefined, onReport)

    const icon = screen.getByRole("button", { name: "Přátelé – možnosti" })
    expect(icon).not.toHaveTextContent("Přátelé")
    await userEvent.click(icon)
    expect(screen.getByText("Jste přátelé")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("menuitem", { name: "Odebrat z přátel" }))
    const dialog = screen.getByRole("dialog", { name: "Odebrat z přátel?" })
    expect(
      within(dialog).getByText(
        "Přestanete vidět, kam chodíte. Petra Nováková se o tom nedozví a přidat se můžete znovu.",
      ),
    ).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Zpět" }))
    // back on the icon the menu came from, not lost on <body> (review #429)
    await waitFor(() => expect(icon).toHaveFocus())
    expect(api.delete).not.toHaveBeenCalled()

    await userEvent.click(icon)
    await userEvent.click(screen.getByRole("menuitem", { name: "Nahlásit uživatele" }))
    expect(onReport).toHaveBeenCalledOnce()

    await userEvent.click(icon)
    await userEvent.click(screen.getByRole("menuitem", { name: "Odebrat z přátel" }))
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Odebrat" }),
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Odebráno z přátel."))
    expect(api.delete).toHaveBeenCalledWith("friends/petra", {
      searchParams: { intent: "unfriend" },
    })
  })

  it("a refusal says why in the API's words", async () => {
    api.post.mockReturnValue({ json: () => Promise.reject(new Error("Žádost už je odeslaná.")) })
    await show("none")

    await userEvent.click(screen.getByRole("button", { name: "Přidat do přátel" }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Žádost už je odeslaná."))
  })

  it("over the day's limit of new requests (#84): the API's sentence, as in Najdi parťáka", async () => {
    api.post.mockReturnValue({
      json: () =>
        Promise.reject(
          Object.assign(new Error("Na dnešek máš přidáno dost. Další lidi můžeš přidat zítra."), {
            response: { status: 429 },
          }),
        ),
    })
    await show("none")

    await userEvent.click(screen.getByRole("button", { name: "Přidat do přátel" }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Na dnešek máš přidáno dost. Další lidi můžeš přidat zítra.",
      ),
    )
  })

  it("nothing on one's own profile", async () => {
    const { container } = await show("self")

    expect(container).toBeEmptyDOMElement()
  })
})
