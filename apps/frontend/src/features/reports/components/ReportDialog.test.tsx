import { useRef, useState } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  REPORT_ALREADY,
  REPORT_THANKS,
  ReportDialog,
} from "@/features/reports/components/ReportDialog"

const { api } = vi.hoisted(() => ({ api: { post: vi.fn() } }))
// leaving the page with unsaved text is FormDialog's own test; here there is no router
vi.mock("@/hooks/useConfirmLeave", () => ({
  useConfirmLeave: () => ({ isAsking: false, stay: vi.fn(), leave: vi.fn() }),
}))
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

/** ky's ResponsePromise: the answer is read with `.json()`. */
const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })
const refusal = (error: Error) => ({ json: () => Promise.reject(error) })

beforeEach(() => {
  api.post.mockReset().mockReturnValue(answer({ hasOpenReport: false }))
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

  it("a second report while the first is open says the superadmin is on it (#67)", async () => {
    api.post.mockReturnValue(answer({ hasOpenReport: true }))
    renderDialog()
    await open()

    await userEvent.click(screen.getByRole("radio", { name: "Spam nebo podvod" }))
    await userEvent.click(screen.getByRole("button", { name: "Odeslat" }))

    // its own title: nothing was sent this time (review #605)
    const dialog = await screen.findByRole("dialog", { name: "Už nahlášeno" })
    expect(dialog).toHaveTextContent(REPORT_ALREADY)
    expect(dialog).not.toHaveTextContent("Nahlášení je odeslané")
    expect(dialog).not.toHaveTextContent(REPORT_THANKS)
    expect(REPORT_ALREADY).toBe("Nahlášení už máme, správce HobbyHubu se jím zabývá.")
  })

  it("after a second report, the next one starts again from the form", async () => {
    api.post.mockReturnValueOnce(answer({ hasOpenReport: true }))
    renderDialog()
    await open()
    await userEvent.click(screen.getByRole("radio", { name: "Spam nebo podvod" }))
    await userEvent.click(screen.getByRole("button", { name: "Odeslat" }))
    // the footer's „Zavřít“ or the corner's: both close it
    const [close] = await screen.findAllByRole("button", { name: "Zavřít" })
    await userEvent.click(close!)

    await open()
    expect(screen.getByRole("button", { name: "Odeslat" })).toBeInTheDocument()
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
    api.post.mockReturnValue(refusal(new Error("Vlastní akci nahlásit nejde.")))
    renderDialog()
    await open()

    await userEvent.click(screen.getByRole("radio", { name: "Nebezpečné chování" }))
    await userEvent.click(screen.getByRole("button", { name: "Odeslat" }))

    expect(await screen.findByText("Vlastní akci nahlásit nejde.")).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "Nebezpečné chování" })).toBeChecked()
  })
})

describe("ReportDialog at a rating (#67)", () => {
  it("a short trigger named after the rating, the dialog's own title and the reported text", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ReportDialog
          targetType="participant_rating"
          targetId="pr1"
          label="Nahlásit"
          title="Nahlásit hodnocení"
          triggerName="Nahlásit hodnocení od Petra Malá"
          quote="Nespolehlivý, nechodí."
        />
      </QueryClientProvider>,
    )

    const trigger = screen.getByRole("button", { name: "Nahlásit hodnocení od Petra Malá" })
    expect(trigger).toHaveTextContent("Nahlásit")
    await userEvent.click(trigger)
    const dialog = screen.getByRole("dialog", { name: "Nahlásit hodnocení" })
    expect(dialog).toHaveTextContent("„Nespolehlivý, nechodí.“")

    await userEvent.click(screen.getByRole("radio", { name: "Nevhodný obsah" }))
    await userEvent.click(screen.getByRole("button", { name: "Odeslat" }))
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("reports", {
        json: {
          targetType: "participant_rating",
          targetId: "pr1",
          reason: "inappropriate",
          note: null,
        },
      }),
    )
    expect(await screen.findByText(REPORT_THANKS)).toBeInTheDocument()
  })
})

describe("ReportDialog at a rating without a comment (#67, review #605)", () => {
  const renderRating = (stars: { stars: number; organizerStars?: number | null }) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ReportDialog
          targetType="rating"
          targetId="r1"
          label="Nahlásit"
          title="Nahlásit hodnocení"
          triggerName="Nahlásit hodnocení od Petra Malá"
          quote={null}
          stars={stars}
        />
      </QueryClientProvider>,
    )

  it("shows the stars where there is no comment to quote", async () => {
    renderRating({ stars: 1 })
    await userEvent.click(screen.getByRole("button", { name: "Nahlásit hodnocení od Petra Malá" }))

    const dialog = screen.getByRole("dialog", { name: "Nahlásit hodnocení" })
    expect(dialog).toHaveTextContent("★ 1 · bez komentáře")
    expect(dialog).not.toHaveTextContent("„")
  })

  it("an event's rating with both stars", async () => {
    renderRating({ stars: 2, organizerStars: 1 })
    await userEvent.click(screen.getByRole("button", { name: "Nahlásit hodnocení od Petra Malá" }))

    expect(screen.getByRole("dialog")).toHaveTextContent(
      "akce ★ 2 · organizátor ★ 1 · bez komentáře",
    )
  })

  it("opened from a menu (N46): no trigger of its own, closing tells the opener", async () => {
    const onOpenChange = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ReportDialog
          targetType="user"
          targetId="u1"
          label="Nahlásit uživatele"
          isOpen
          onOpenChange={onOpenChange}
        />
      </QueryClientProvider>,
    )

    expect(screen.getByRole("dialog", { name: "Nahlásit uživatele" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Nahlásit uživatele" })).not.toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("closed, it gives the focus back to the menu's button, not to <body> (review #429)", async () => {
    const client = new QueryClient()
    function FromMenu() {
      const [isOpen, setIsOpen] = useState(false)
      const opener = useRef<HTMLButtonElement>(null)
      return (
        <QueryClientProvider client={client}>
          <button
            ref={opener}
            type="button"
          >
            Přátelé – možnosti
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(true)}
          >
            Menu item
          </button>
          <ReportDialog
            targetType="user"
            targetId="u1"
            label="Nahlásit uživatele"
            isOpen={isOpen}
            onOpenChange={setIsOpen}
            returnFocusTo={opener}
          />
        </QueryClientProvider>
      )
    }
    render(<FromMenu />)

    await userEvent.click(screen.getByRole("button", { name: "Menu item" }))
    await userEvent.keyboard("{Escape}")

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Přátelé – možnosti" })).toHaveFocus(),
    )
  })
})
