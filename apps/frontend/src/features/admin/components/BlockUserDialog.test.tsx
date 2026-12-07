import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { BlockPreview } from "@/features/admin/lib/blockUser"

import { BlockUserDialog } from "./BlockUserDialog"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({ api, HTTPError: Error }))

const organizer: BlockPreview = {
  name: "Marek Dvořák",
  upcomingEvents: 2,
  signedUp: 23,
  groups: [{ id: "g1", name: "Běžci investoři", members: 41 }],
  openReports: 4,
}

const onBlocked = vi.fn()
const onFailed = vi.fn()

const open = async (preview: BlockPreview = organizer) => {
  api.get.mockReturnValue({ json: () => Promise.resolve(preview) })
  await renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <BlockUserDialog
        userId="u1"
        trigger={{ label: "Zablokovat uživatele" }}
        onBlocked={onBlocked}
        onFailed={onFailed}
      />
    </QueryClientProvider>,
  )
  await userEvent.click(screen.getByRole("button", { name: "Zablokovat uživatele" }))
  return screen.findByRole("dialog", { name: "Zablokovat uživatele?" })
}

beforeEach(() => {
  api.post.mockReset().mockReturnValue({ json: () => Promise.resolve({}) })
  onBlocked.mockReset()
  onFailed.mockReset()
})

describe("BlockUserDialog (#71, Figma S-02b)", () => {
  it("says what the block does to this user", async () => {
    const dialog = await open()

    expect(
      await within(dialog).findByText(/Pořádá 2 nadcházející akce \(přihlášených: 23\)/),
    ).toBeInTheDocument()
    expect(within(dialog).getByText(/4 otevřená nahlášení/)).toBeInTheDocument()
    expect(within(dialog).getByText("Blokace jde vrátit v historii.")).toBeInTheDocument()
  })

  it("asks for the reason's kind and text before it blocks", async () => {
    const dialog = await open()

    await userEvent.click(within(dialog).getByRole("button", { name: "Zablokovat" }))

    expect(await within(dialog).findByText("Vyber důvod zablokování")).toBeInTheDocument()
    expect(within(dialog).getByText("Napiš, proč uživatele blokuješ")).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it("cancels the upcoming events by default", async () => {
    const dialog = await open()
    await within(dialog).findByText(/Pořádá 2/)

    expect(within(dialog).getByRole("radio", { name: /Zrušit/ })).toBeChecked()
    await userEvent.click(within(dialog).getByRole("radio", { name: "Spam nebo podvod" }))
    await userEvent.type(within(dialog).getByRole("textbox"), "  Investice místo sportu.  ")
    await userEvent.click(within(dialog).getByRole("button", { name: "Zablokovat" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("admin/users/u1/block", {
        json: { reasonKind: "spam", reason: "Investice místo sportu.", upcoming: "cancel" },
      }),
    )
    expect(onBlocked).toHaveBeenCalled()
  })

  it("„Jen deaktivovat“ keeps them to come back with an unblock", async () => {
    const dialog = await open()
    await within(dialog).findByText(/Pořádá 2/)

    await userEvent.click(within(dialog).getByRole("radio", { name: "Jiné" }))
    await userEvent.type(within(dialog).getByRole("textbox"), "Prodejní akce.")
    await userEvent.click(within(dialog).getByRole("radio", { name: /Jen deaktivovat/ }))
    await userEvent.click(within(dialog).getByRole("button", { name: "Zablokovat" }))

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("admin/users/u1/block", {
        json: { reasonKind: "other", reason: "Prodejní akce.", upcoming: "deactivate" },
      }),
    )
  })

  it("no events to decide about: no choice", async () => {
    const dialog = await open({ ...organizer, upcomingEvents: 0, signedUp: 0, groups: [] })
    await within(dialog).findByText(/odhlásí všude/)

    expect(within(dialog).queryByRole("radio", { name: /Zrušit/ })).toBeNull()
  })

  it("a failed block stays open and says why", async () => {
    api.post.mockImplementation(() => Promise.reject(new Error("Uživatel už je zablokovaný.")))
    const dialog = await open()

    await userEvent.click(within(dialog).getByRole("radio", { name: "Jiné" }))
    await userEvent.type(within(dialog).getByRole("textbox"), "Spam.")
    await userEvent.click(within(dialog).getByRole("button", { name: "Zablokovat" }))

    await waitFor(() => expect(onFailed).toHaveBeenCalled())
    expect(onBlocked).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })
})
