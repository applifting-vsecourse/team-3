import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"

import type * as ApiClient from "@/lib/api-client"

import { useOnboardingInvite } from "@/features/invites/hooks/useOnboardingInvite"
import { pendingInvite, rememberInvite } from "@/features/invites/lib/invite"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api,
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const CODE = "q3Zr1hXkE0bLw9yT2vNcAa"
const FROM = `/pozvanka/${CODE}`
const json = (data: unknown) => ({ json: () => Promise.resolve(data) })
const tomas = { id: "u1", nickname: "Tomáš Novák", interests: [], upcomingEventsCount: 0 }

/** The onboarding page in short: „Uložit“ waits for the invite step, then moves on. */
function Onboarding({ viewerId, onDone }: { viewerId: string; onDone: () => void }) {
  const invite = useOnboardingInvite(viewerId, FROM)
  return (
    <>
      <button onClick={() => void invite.offer().then(onDone)}>Uložit</button>
      {invite.step}
    </>
  )
}

const show = (viewerId = "me") => {
  // opened signed out before the sign-up: remembered in this browser too
  rememberInvite(CODE)
  const onDone = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Onboarding
        viewerId={viewerId}
        onDone={onDone}
      />
    </QueryClientProvider>,
  )
  return onDone
}

describe("the onboarding's invite step (#406, #554)", () => {
  afterEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it("the last step sends a friend request that waits for the inviter, then goes on (#554)", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue(json(tomas))
    api.post.mockReturnValue(json({ state: "outgoing" }))
    const onDone = show()

    await user.click(screen.getByRole("button", { name: "Uložit" }))
    expect(
      await screen.findByRole("heading", { name: "Tomáš Novák tě sem zve" }),
    ).toBeInTheDocument()
    expect(
      screen.getByText("Pošli žádost o přátelství. Až ji přijme, uvidíte navzájem, kam chodíte."),
    ).toBeInTheDocument()
    expect(onDone).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Poslat žádost o přátelství" }))

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(api.post).toHaveBeenCalledWith(`invites/${CODE}/accept`, {
      json: { befriend: true },
    })
    expect(toast.success).toHaveBeenCalledWith("Žádost odeslána. Až ji přijme, uvidíš, kam chodí.")
    // answered: the browser forgets the remembered code
    expect(pendingInvite(undefined)).toBeNull()
  })

  it("the inviter had asked first: accepting it makes friends, said so", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue(json(tomas))
    api.post.mockReturnValue(json({ state: "friends" }))
    const onDone = show()

    await user.click(screen.getByRole("button", { name: "Uložit" }))
    await user.click(await screen.findByRole("button", { name: "Poslat žádost o přátelství" }))

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(toast.success).toHaveBeenCalledWith("Tomáš Novák je teď mezi přáteli.")
  })

  it("while sending: one request only, the buttons wait (double submit)", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue(json(tomas))
    api.post.mockReturnValue({ json: () => new Promise(vi.fn()) })
    show()

    await user.click(screen.getByRole("button", { name: "Uložit" }))
    await user.click(await screen.findByRole("button", { name: "Poslat žádost o přátelství" }))

    const sending = screen.getByRole("button", { name: "Poslat žádost o přátelství" })
    await waitFor(() => expect(sending).toBeDisabled())
    expect(screen.getByRole("button", { name: "Teď ne" })).toBeDisabled()
    await user.click(sending)
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it("a failed request (the daily limit) says why and stays, „Teď ne“ still goes on", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue(json(tomas))
    api.post.mockReturnValue({
      json: () => Promise.reject(new Error("Dnešní limit žádostí je vyčerpaný.")),
    })
    const onDone = show()

    await user.click(screen.getByRole("button", { name: "Uložit" }))
    await user.click(await screen.findByRole("button", { name: "Poslat žádost o přátelství" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Dnešní limit žádostí je vyčerpaný.")
    expect(onDone).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Poslat žádost o přátelství" })).toBeEnabled()

    api.post.mockReturnValue(json({ state: "none" }))
    await user.click(screen.getByRole("button", { name: "Teď ne" }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
  })

  it("„Teď ne“: goes on at once, the inviter only hears who joined", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue(json(tomas))
    api.post.mockReturnValue(json({ state: "none" }))
    const onDone = show()

    await user.click(screen.getByRole("button", { name: "Uložit" }))
    await user.click(await screen.findByRole("button", { name: "Teď ne" }))

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(api.post).toHaveBeenCalledWith(`invites/${CODE}/accept`, {
      json: { befriend: false },
    })
    expect(toast.success).not.toHaveBeenCalled()
    expect(screen.queryByRole("heading", { name: /tě sem zve/ })).not.toBeInTheDocument()
  })

  it("one's own link: no step", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue(json({ ...tomas, id: "me", name: "Já" }))
    const onDone = show("me")

    await user.click(screen.getByRole("button", { name: "Uložit" }))

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(screen.queryByRole("heading", { name: /tě sem zve/ })).not.toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it("offline: tried again, then the onboarding goes on and says where the invite is (QA-A213)", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue({ json: () => Promise.reject(new Error("offline")) })
    const onDone = show()

    await user.click(screen.getByRole("button", { name: "Uložit" }))

    await waitFor(() => expect(onDone).toHaveBeenCalled(), { timeout: 6000 })
    expect(api.get).toHaveBeenCalledTimes(3)
    expect(api.post).not.toHaveBeenCalled()
    expect(pendingInvite(undefined)).toBe(CODE)
    expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
      expect.stringContaining("Otevři jeho odkaz znovu"),
      expect.anything(),
    )
  }, 10_000)

  it("an invalid code (404): no step, never asked again", async () => {
    const user = userEvent.setup()
    const { HTTPError } = await import("@/lib/api-client")
    const notFound = Object.create(HTTPError.prototype) as InstanceType<typeof HTTPError>
    Object.defineProperty(notFound, "response", { value: { status: 404 } })
    api.get.mockReturnValue({ json: () => Promise.reject(notFound) })
    const onDone = show()

    await user.click(screen.getByRole("button", { name: "Uložit" }))

    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(pendingInvite(undefined)).toBeNull()
  })
})
