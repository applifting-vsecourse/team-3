import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"

import type * as ApiClient from "@/lib/api-client"

import { GroupInviteLinkSection } from "@/features/groups/components/GroupInviteLinkSection"

const { api } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api,
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const URL_1 = "https://hobbyhub.test/pozvanka-do-skupiny/q3Zr1hXkE0bLw9yT2vNcAa"
const URL_2 = "https://hobbyhub.test/pozvanka-do-skupiny/AQEBAQEBAQEBAQEBAQEBAQ"
const json = (data: unknown) => ({ json: () => Promise.resolve(data) })
const invite = (patch: Record<string, unknown> = {}) => ({
  code: "q3Zr1hXkE0bLw9yT2vNcAa",
  url: URL_1,
  expiresAt: "2026-12-19T12:00:00.000Z",
  isExpired: false,
  ...patch,
})

const show = (current: unknown, isClosed = true) => {
  api.get.mockReturnValue(json({ invite: current }))
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GroupInviteLinkSection
        groupId="g1"
        groupName="Volejbal Letná"
        isClosed={isClosed}
      />
    </QueryClientProvider>,
  )
}

describe("„Pozvánka bez schvalování“ in the group's management (#352)", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("without a link, says what it does and creates one", async () => {
    const user = userEvent.setup()
    show(null)
    api.post.mockReturnValue(json(invite()))

    expect(
      await screen.findByText(
        "Kdo přijde přes odkaz, je rovnou členem, bez žádosti a schvalování. Odkaz platí 14 dní a kdykoli ho můžeš zneplatnit.",
      ),
    ).toBeInTheDocument()
    await user.click(await screen.findByRole("button", { name: "Vytvořit odkaz" }))

    expect(api.post).toHaveBeenCalledWith("groups/g1/invite")
    expect(await screen.findByLabelText("Odkaz s pozvánkou")).toHaveValue(URL_1)
  })

  it("shows the link, until when it is valid, and copies it", async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    show(invite())

    expect(await screen.findByLabelText("Odkaz s pozvánkou")).toHaveValue(URL_1)
    expect(screen.getByText("Platí do 19. 12.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Kopírovat" }))

    expect(writeText).toHaveBeenCalledWith(URL_1)
    expect(toast.success).toHaveBeenCalledWith("Odkaz je zkopírovaný.")
  })

  it("an expired link offers a new one instead of copying it", async () => {
    show(invite({ isExpired: true }))

    expect(await screen.findByText("Poslední odkaz vypršel, vytvoř nový.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Vytvořit nový odkaz" })).toBeInTheDocument()
    expect(screen.queryByLabelText("Odkaz s pozvánkou")).not.toBeInTheDocument()
  })

  it("a new link replaces the old after a confirmation", async () => {
    const user = userEvent.setup()
    show(invite())
    api.post.mockReturnValue(json(invite({ code: "AQEBAQEBAQEBAQEBAQEBAQ", url: URL_2 })))

    await user.click(await screen.findByRole("button", { name: "Vytvořit nový odkaz" }))
    const dialog = screen.getByRole("dialog", { name: "Vytvořit nový odkaz?" })
    await user.click(within(dialog).getByRole("button", { name: "Vytvořit nový odkaz" }))

    expect(await screen.findByLabelText("Odkaz s pozvánkou")).toHaveValue(URL_2)
    expect(toast.success).toHaveBeenCalledWith("Nový odkaz je připravený.")
  })

  it("revokes the link after a confirmation", async () => {
    const user = userEvent.setup()
    show(invite())
    api.delete.mockResolvedValue(undefined)

    await user.click(await screen.findByRole("button", { name: "Zneplatnit" }))
    const dialog = screen.getByRole("dialog", { name: "Zneplatnit odkaz?" })
    await user.click(within(dialog).getByRole("button", { name: "Zneplatnit odkaz" }))

    expect(api.delete).toHaveBeenCalledWith("groups/g1/invite")
    expect(await screen.findByRole("button", { name: "Vytvořit odkaz" })).toBeInTheDocument()
  })

  it("sends the link by e-mail", async () => {
    const user = userEvent.setup()
    show(invite())
    api.post.mockResolvedValue(undefined)

    await user.click(await screen.findByRole("button", { name: "Poslat e-mailem" }))
    const dialog = screen.getByRole("dialog", { name: "Poslat pozvánku e-mailem" })
    await user.type(within(dialog).getByLabelText("E-mail"), " kamarad@example.cz ")
    await user.click(within(dialog).getByRole("button", { name: "Poslat pozvánku" }))

    expect(api.post).toHaveBeenCalledWith("groups/g1/invite/email", {
      json: { email: "kamarad@example.cz" },
    })
    expect(toast.success).toHaveBeenCalledWith("Pozvánka je odeslaná.")
  })

  it("keeps the dialog open with the API's reason when sending fails", async () => {
    const user = userEvent.setup()
    show(invite())
    api.post.mockRejectedValue(new Error("Dnes už pozvánek e-mailem odešlo hodně. Zkus to zítra."))

    await user.click(await screen.findByRole("button", { name: "Poslat e-mailem" }))
    const dialog = screen.getByRole("dialog", { name: "Poslat pozvánku e-mailem" })
    await user.type(within(dialog).getByLabelText("E-mail"), "kamarad@example.cz")
    await user.click(within(dialog).getByRole("button", { name: "Poslat pozvánku" }))

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Dnes už pozvánek e-mailem odešlo hodně. Zkus to zítra.",
    )
  })
})
