import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { REPORT_THANKS, ReportDialog } from "@/features/reports/components/ReportDialog"

const { api } = vi.hoisted(() => ({ api: { post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api }))

const renderDialog = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReportDialog
        targetType="event"
        targetId="e1"
        label="Nahlásit akci"
      />
    </QueryClientProvider>,
  )

const open = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Nahlásit akci" }))
  return screen.getByRole("dialog", { name: "Nahlásit akci" })
}

beforeEach(() => {
  api.post.mockReset().mockResolvedValue(undefined)
})

describe("ReportDialog (#542)", () => {
  it("offers the four reasons, an optional note and Odeslat", async () => {
    renderDialog()
    const dialog = await open()

    const reasons = screen.getByRole("radiogroup", { name: "Co se děje? *" })
    expect(Array.from(reasons.querySelectorAll("label")).map((label) => label.textContent)).toEqual(
      ["Spam nebo podvod", "Nevhodný obsah", "Nebezpečné chování", "Něco jiného"],
    )
    expect(screen.getByLabelText("Poznámka")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Odeslat" })).toBeInTheDocument()
    // said before sending, too
    expect(dialog).toHaveTextContent("Nahlášený se nedozví, kdo to nahlásil.")
  })

  it("a reason is required; nothing is sent without one", async () => {
    renderDialog()
    await open()

    await userEvent.click(screen.getByRole("button", { name: "Odeslat" }))

    expect(await screen.findByText("Vyber, co se děje")).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it("a note over 500 characters is refused under the field", async () => {
    renderDialog()
    await open()

    await userEvent.click(screen.getByRole("radio", { name: "Nevhodný obsah" }))
    // paste: typing 501 characters one by one is slow
    await userEvent.click(screen.getByLabelText("Poznámka"))
    await userEvent.paste("a".repeat(501))
    await userEvent.click(screen.getByRole("button", { name: "Odeslat" }))

    expect(await screen.findByText("Poznámka může mít nejvýš 500 znaků")).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it("sends the reason and the trimmed note, then thanks calmly", async () => {
    renderDialog()
    await open()

    await userEvent.click(screen.getByRole("radio", { name: "Spam nebo podvod" }))
    await userEvent.type(screen.getByLabelText("Poznámka"), "  Prodává permanentky.  ")
    await userEvent.click(screen.getByRole("button", { name: "Odeslat" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("reports", {
        json: { targetType: "event", targetId: "e1", reason: "spam", note: "Prodává permanentky." },
      }),
    )
    const thanks = await screen.findByRole("dialog", { name: "Nahlášení je odeslané" })
    expect(thanks).toHaveTextContent(REPORT_THANKS)
    expect(REPORT_THANKS).toBe("Díky, podíváme se na to. Nahlášený se nedozví, kdo to nahlásil.")
    // the focused „Odeslat“ is gone; focus moves to the footer's „Zavřít“, not to the body
    const focused = document.activeElement
    expect(focused).toHaveTextContent("Zavřít")
    expect(focused?.closest('[data-slot="dialog-footer"]')).not.toBeNull()
  })

  it("without a note it sends null", async () => {
    renderDialog()
    await open()

    await userEvent.click(screen.getByRole("radio", { name: "Něco jiného" }))
    await userEvent.click(screen.getByRole("button", { name: "Odeslat" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("reports", {
        json: { targetType: "event", targetId: "e1", reason: "other", note: null },
      }),
    )
  })

  it("a refusal shows the API's reason and keeps what was filled in", async () => {
    api.post.mockRejectedValue(new Error("Vlastní akci nahlásit nejde."))
    renderDialog()
    await open()

    await userEvent.click(screen.getByRole("radio", { name: "Nebezpečné chování" }))
    await userEvent.click(screen.getByRole("button", { name: "Odeslat" }))

    expect(await screen.findByText("Vlastní akci nahlásit nejde.")).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "Nebezpečné chování" })).toBeChecked()
  })
})
