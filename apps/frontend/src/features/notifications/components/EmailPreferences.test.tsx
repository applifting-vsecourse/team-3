import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EmailPreferences } from "@/features/notifications/components/EmailPreferences"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), patch: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const asJson = (body: unknown) => ({ json: () => Promise.resolve(body) })
const allOn = {
  emailReminders: true,
  emailEventUpdates: true,
  emailRequests: true,
  emailMessages: true,
}

const show = (isRecommendationsShown = false) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <EmailPreferences
        viewerId="jakub"
        isRecommendationsShown={isRecommendationsShown}
      />
    </QueryClientProvider>,
  )

describe("EmailPreferences (PO-13)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("with the paid plan on: „Propagované akce v okolí“ too, saved on its own (#104)", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue(asJson({ ...allOn, emailRecommendations: true }))
    api.patch.mockReturnValue(asJson({ ...allOn, emailRecommendations: false }))
    show(true)

    const recommendations = await screen.findByRole("switch", {
      name: "Propagované akce v okolí (nejvýš jednou týdně)",
    })
    expect(recommendations).toBeChecked()
    expect(screen.getAllByRole("switch")).toHaveLength(5)
    await user.click(recommendations)
    expect(api.patch).toHaveBeenCalledWith("notifications/email-preferences", {
      json: { emailRecommendations: false },
    })
  })

  it("shows one switch per group, named by its label, as the API has them", async () => {
    api.get.mockReturnValue(asJson({ ...allOn, emailMessages: false }))
    show()

    expect(await screen.findByRole("switch", { name: "Připomínky akcí" })).toBeChecked()
    expect(screen.getByRole("switch", { name: "Změny a zrušení akcí, na které jdu" })).toBeChecked()
    expect(screen.getByRole("switch", { name: "Žádosti a přátelé" })).toBeChecked()
    expect(
      screen.getByRole("switch", { name: "Zprávy organizátorů, oznámení a nové akce skupin" }),
    ).not.toBeChecked()
    expect(screen.getAllByRole("switch")).toHaveLength(4)
    expect(screen.getByRole("heading", { name: "E-maily" })).toBeInTheDocument()
    expect(screen.getByText(/Upozornění v aplikaci dostaneš vždy/)).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith("notifications/email-preferences")
  })

  it("switching one off saves only that group, at once", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValueOnce(asJson(allOn))
    // what the API has after the save, read again once it settles
    api.get.mockReturnValue(asJson({ ...allOn, emailReminders: false }))
    api.patch.mockReturnValue(asJson({ ...allOn, emailReminders: false }))
    show()

    const reminders = await screen.findByRole("switch", { name: "Připomínky akcí" })
    await user.click(reminders)

    await waitFor(() => expect(reminders).not.toBeChecked())
    expect(api.patch).toHaveBeenCalledWith("notifications/email-preferences", {
      json: { emailReminders: false },
    })
  })

  it("clicking the label flips the switch too", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue(asJson(allOn))
    api.patch.mockReturnValue(asJson({ ...allOn, emailRequests: false }))
    show()

    await user.click(await screen.findByText("Žádosti a přátelé"))

    expect(api.patch).toHaveBeenCalledWith("notifications/email-preferences", {
      json: { emailRequests: false },
    })
  })

  it("a failed save puts the switch back and says so", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValue(asJson(allOn))
    api.patch.mockReturnValue({ json: () => Promise.reject(new Error("offline")) })
    show()

    const messages = await screen.findByRole("switch", {
      name: "Zprávy organizátorů, oznámení a nové akce skupin",
    })
    await user.click(messages)

    expect(await screen.findByRole("alert")).toHaveTextContent("Změnu se nepodařilo uložit.")
    await waitFor(() => expect(messages).toBeChecked())
  })

  it("a failed load offers a retry", async () => {
    const user = userEvent.setup()
    api.get.mockReturnValueOnce({ json: () => Promise.reject(new Error("offline")) })
    show()

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Nastavení e-mailů se nepodařilo načíst.",
    )
    api.get.mockReturnValue(asJson(allOn))
    await user.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(await screen.findAllByRole("switch")).toHaveLength(4)
  })
})
