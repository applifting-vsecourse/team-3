import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { InviteFriendButton } from "@/features/invites/components/InviteFriendButton"
import { inviteShareText } from "@/features/invites/lib/invite"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const URL_ = "http://localhost:3000/pozvanka/AbCdEfGhIjKlMnOpQrStUv"
const NAME = "Pozvi kamaráda"
const mine = { code: "AbCdEfGhIjKlMnOpQrStUv", url: URL_, joinedCount: 0 }

const buttons = async () => {
  await waitFor(() => expect(screen.getAllByRole("button", { name: NAME })).toHaveLength(2))
  return screen.getAllByRole("button", { name: NAME })
}

const show = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <InviteFriendButton
        viewerId="me"
        interests={["Volejbal", "Běh"]}
      />
    </QueryClientProvider>,
  )

describe("„Pozvi kamaráda“ in the band of Můj profil (#554)", () => {
  const share = vi.fn()
  const writeText = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    api.get.mockReturnValue({ json: () => Promise.resolve(mine) })
    Object.defineProperty(navigator, "share", { value: share, configurable: true })
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
  })
  afterEach(() => {
    Reflect.deleteProperty(navigator, "share")
  })

  it("waits, disabled and busy, until my link is there", () => {
    api.get.mockReturnValue({ json: () => new Promise(vi.fn()) })
    show()

    const button = screen.getByRole("button", { name: NAME })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute("aria-busy", "true")
  })

  it("on a phone opens the share sheet with the invite's message and my link", async () => {
    share.mockResolvedValue(undefined)
    show()

    const [phone] = await buttons()
    expect(phone).toHaveClass("md:hidden")
    await userEvent.click(phone!)

    expect(share).toHaveBeenCalledWith({
      title: "Pozvánka na HobbyHub",
      url: URL_,
      text: inviteShareText(["Volejbal", "Běh"]),
    })
    expect(api.get).toHaveBeenCalledWith("invites/me")
  })

  it("on desktop copies the link with a toast", async () => {
    writeText.mockResolvedValue(undefined)
    show()

    const desktop = (await buttons())[1]!
    expect(desktop).toHaveClass("hidden", "md:inline-flex")
    await userEvent.click(desktop)

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný."))
    expect(writeText).toHaveBeenCalledWith(URL_)
    expect(share).not.toHaveBeenCalled()
  })

  it("a failed copy says so", async () => {
    writeText.mockRejectedValue(new Error("denied"))
    show()

    await userEvent.click((await buttons())[1]!)

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Odkaz se nepodařilo zkopírovat."))
  })

  it("my link failed to load: a tap tries again, and says so when it fails once more", async () => {
    api.get.mockReturnValue({ json: () => Promise.reject(new Error("offline")) })
    show()

    const button = await screen.findByRole("button", { name: NAME })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Odkaz s pozvánkou se nepodařilo načíst. Zkus to znovu.",
      ),
    )
    expect(api.get).toHaveBeenCalledTimes(2)
  })

  it("my link failed to load, then the retry works: the real share buttons", async () => {
    api.get.mockReturnValueOnce({ json: () => Promise.reject(new Error("offline")) })
    show()

    const button = await screen.findByRole("button", { name: NAME })
    await waitFor(() => expect(button).toBeEnabled())
    await userEvent.click(button)

    expect(await buttons()).toHaveLength(2)
    expect(toast.error).not.toHaveBeenCalled()
  })
})
