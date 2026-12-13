import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { EmailUnsubscribe } from "@/features/notifications/components/EmailUnsubscribe"

const { api, apiErrorCode } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorCode: vi.fn(),
}))
vi.mock("@/lib/api-client", () => ({ api, apiErrorCode }))

const asJson = (body: unknown) => ({ json: () => Promise.resolve(body) })
const failing = () => ({ json: () => Promise.reject(new Error("404")) })

const show = () =>
  renderWithRouter(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <EmailUnsubscribe token="u1.emailMessages.sig" />
    </QueryClientProvider>,
  )

describe("EmailUnsubscribe (QA-A059)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("opening the link changes nothing, one click turns these e-mails off and „Vrátit“ back on", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue(asJson({ group: "emailMessages", isSubscribed: true }))
    api.post.mockReturnValue(asJson({ group: "emailMessages", isSubscribed: false }))
    api.delete.mockReturnValue(asJson({ group: "emailMessages", isSubscribed: true }))
    await show()

    expect(
      await screen.findByText(
        "Přestaneme ti posílat e-maily „Zprávy organizátorů a oznámení skupin“. Upozornění v aplikaci zůstanou.",
      ),
    ).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Odhlásit" }))
    expect(api.post).toHaveBeenCalledWith("email-unsubscribe/u1.emailMessages.sig")
    expect(await screen.findByRole("heading", { name: "Odhlášeno" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Vrátit" }))
    expect(api.delete).toHaveBeenCalledWith("email-unsubscribe/u1.emailMessages.sig")
    expect(
      await screen.findByRole("heading", { name: "Odhlásit tyhle e-maily?" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Nastavení e-mailů" })).toHaveAttribute(
      "href",
      "/profil/nastaveni",
    )
  })

  it("a link that doesn't work says so and leads to the settings", async () => {
    api.get.mockReturnValue(failing())
    apiErrorCode.mockReturnValue("UNSUBSCRIBE_LINK_INVALID")
    await show()

    expect(
      await screen.findByRole("heading", { name: "Odkaz na odhlášení neplatí" }),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Zkusit znovu" })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Nastavení e-mailů" })).toBeInTheDocument()
  })

  it("a failed load offers to try again", async () => {
    api.get.mockReturnValue(failing())
    apiErrorCode.mockReturnValue(undefined)
    await show()

    expect(
      await screen.findByRole("heading", { name: "Odhlášení se nepodařilo načíst" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Zkusit znovu" })).toBeInTheDocument()
  })
})
