import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type * as ApiClient from "@/lib/api-client"

import { groupKeys } from "@/features/groups/api/groupsQueryOptions"

import { SendAnnouncementButton } from "./SendAnnouncementButton"

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}))
// leaving the page with unsaved text is FormDialog's own test; here there is no router
vi.mock("@/hooks/useConfirmLeave", () => ({
  useConfirmLeave: () => ({ isAsking: false, stay: vi.fn(), leave: vi.fn() }),
}))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api,
  // the real ones need ky's HTTPError; here the rejection carries its messages and code itself
  apiValidationMessages: (error: unknown) => (error as { validation?: string[] }).validation ?? [],
  apiErrorCode: (error: unknown) => (error as { code?: string }).code,
}))
vi.mock("sonner", () => ({ toast }))

const sent = {
  id: "an1",
  subject: "Přes svátky se nehraje",
  body: "Pauza do 6. 1.",
  createdAt: "2026-11-08T10:00:00Z",
  sender: { id: "u-tomas", nickname: "Tomáš Dvořák", fullName: null },
}

const answer = (remainingToday: number | null) => ({
  json: () => Promise.resolve({ announcements: [], total: 0, remainingToday }),
})

const renderButton = (queryClient = new QueryClient()) =>
  render(
    <QueryClientProvider client={queryClient}>
      <SendAnnouncementButton
        groupId="g-florbal"
        viewerId="u-tomas"
        memberCount={5}
      />
    </QueryClientProvider>,
  )

const openDialog = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Napsat členům" }))
  return screen.findByRole("dialog", { name: "Napsat členům" })
}

beforeEach(() => {
  api.get.mockReset().mockReturnValue(answer(10))
  api.post.mockReset().mockReturnValue({ json: () => Promise.resolve(sent) })
  toast.success.mockReset()
  toast.error.mockReset()
})

describe("SendAnnouncementButton (#194)", () => {
  it("says who gets it — all five active members, the admin too — and what is left today", async () => {
    renderButton()
    const dialog = await openDialog()

    expect(
      within(dialog).getByText(
        "Oznámení přijde e-mailem všem 5 aktivním členům a uvidí ho na stránce skupiny. Čekající žadatelé ho nedostanou.",
      ),
    ).toBeInTheDocument()
    expect(
      await within(dialog).findByText("Dnes můžeš skupině poslat ještě 10 oznámení."),
    ).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith("groups/g-florbal/announcements")
  })

  it("sends the trimmed subject and text, closes and refreshes the announcements", async () => {
    const queryClient = new QueryClient()
    const invalidate = vi.spyOn(queryClient, "invalidateQueries")
    renderButton(queryClient)
    const dialog = await openDialog()

    await userEvent.type(within(dialog).getByLabelText("Předmět"), "  Přes svátky se nehraje ")
    await userEvent.type(within(dialog).getByLabelText("Text"), "Pauza do 6. 1.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Odeslat" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("groups/g-florbal/announcements", {
        json: { subject: "Přes svátky se nehraje", body: "Pauza do 6. 1." },
      }),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(toast.success).toHaveBeenCalledWith("Oznámení je odeslané")
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["groups", "detail", "g-florbal", "announcements"],
    })
  })

  it("an empty dialog says what is missing under each field and sends nothing", async () => {
    renderButton()
    const dialog = await openDialog()

    await userEvent.type(within(dialog).getByLabelText("Předmět"), "   ")
    await userEvent.click(within(dialog).getByRole("button", { name: "Odeslat" }))

    expect(await within(dialog).findByText("Napiš předmět")).toBeInTheDocument()
    expect(within(dialog).getByText("Napiš text oznámení")).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it("a refusal (e.g. the daily limit) keeps the text and says why in the dialog (QA-A182)", async () => {
    api.post.mockReturnValue({
      json: () =>
        Promise.reject(new Error("Dnes už skupině další oznámení poslat nemůžeš. Zkus to zítra.")),
    })
    renderButton()
    const dialog = await openDialog()

    await userEvent.type(within(dialog).getByLabelText("Předmět"), "Pauza")
    await userEvent.type(within(dialog).getByLabelText("Text"), "Přes svátky se nehraje.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Odeslat" }))

    // in the dialog, not a toast a phone loses (DESIGN.md › Forms)
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Dnes už skupině další oznámení poslat nemůžeš. Zkus to zítra.",
    )
    expect(toast.error).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(within(dialog).getByLabelText("Text")).toHaveValue("Přes svátky se nehraje.")
  })

  it("refused as another admin deactivated the group meanwhile: the group is read again, not its members (QA-A182, #304)", async () => {
    api.post.mockReturnValue({
      json: () =>
        Promise.reject(
          Object.assign(new Error("Skupina už není aktivní."), { code: "GROUP_INACTIVE" }),
        ),
    })
    const queryClient = new QueryClient()
    queryClient.setQueryData(groupKeys.detail("g-florbal"), { id: "g-florbal" })
    queryClient.setQueryData(groupKeys.members("g-florbal"), { members: [] })
    renderButton(queryClient)
    const dialog = await openDialog()

    await userEvent.type(within(dialog).getByLabelText("Předmět"), "Pauza")
    await userEvent.type(within(dialog).getByLabelText("Text"), "Přes svátky se nehraje.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Odeslat" }))

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Skupina už není aktivní.")
    expect(queryClient.getQueryState(groupKeys.detail("g-florbal"))?.isInvalidated).toBe(true)
    // a deactivated group's members answer only 409 (#304)
    expect(queryClient.getQueryState(groupKeys.members("g-florbal"))?.isInvalidated).toBe(false)
  })

  it("the server's refusal of a field shows under it, as „Napsat účastníkům“ (QA-A182)", async () => {
    api.post.mockReturnValue({
      json: () =>
        Promise.reject(
          Object.assign(new Error("Napiš text oznámení"), { validation: ["Napiš text oznámení"] }),
        ),
    })
    renderButton()
    const dialog = await openDialog()

    await userEvent.type(within(dialog).getByLabelText("Předmět"), "Pauza")
    await userEvent.type(within(dialog).getByLabelText("Text"), "Přes svátky.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Odeslat" }))

    expect(await within(dialog).findByText("Napiš text oznámení")).toBeInTheDocument()
    expect(within(dialog).getByLabelText("Text")).toHaveAttribute("aria-invalid", "true")
    expect(within(dialog).queryByRole("alert")).toBeNull()
  })

  it("with today's limit used up, it says so under the text and „Odeslat“ is off", async () => {
    api.get.mockReturnValue(answer(0))
    renderButton()
    const dialog = await openDialog()

    expect(
      await within(dialog).findByText(
        "Dnes už skupině další oznámení poslat nemůžeš. Zkus to zítra.",
      ),
    ).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Odeslat" })).toBeDisabled()
  })
})
