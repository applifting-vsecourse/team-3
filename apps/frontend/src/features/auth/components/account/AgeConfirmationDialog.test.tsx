import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AgeConfirmationDialog } from "./AgeConfirmationDialog"

const state = vi.hoisted(() => ({
  user: null as null | { id?: string; ageConfirmedAt: string | null },
  post: vi.fn(),
  get: vi.fn(),
  signOut: vi.fn(),
}))
// leaving the page with unsaved text is FormDialog's own test; here there is no router
vi.mock("@/hooks/useConfirmLeave", () => ({
  useConfirmLeave: () => ({ isAsking: false, stay: vi.fn(), leave: vi.fn() }),
}))
vi.mock("@/features/auth/hooks/useSession", () => ({ useSession: () => ({ user: state.user }) }))
const { download } = vi.hoisted(() => ({ download: vi.fn() }))
vi.mock("@/features/auth/hooks/useAccountActions", async (original) => ({
  ...(await original<object>()),
  useDownloadMyData: () => ({ mutate: download, isPending: false }),
}))
vi.mock("@/features/auth/hooks/useSignOut", () => ({
  useSignOut: () => ({ mutate: state.signOut, isPending: false, error: null }),
}))
vi.mock("@/lib/api-client", () => ({
  api: { post: state.post, get: state.get },
  apiErrorCode: () => undefined,
}))

const renderDialog = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AgeConfirmationDialog />
    </QueryClientProvider>,
  )

beforeEach(() => {
  state.user = null
  state.post.mockReset().mockReturnValue({ json: () => Promise.resolve({ confirmed: true }) })
  state.signOut.mockReset()
  state.get.mockReset().mockReturnValue({
    json: () =>
      Promise.resolve({
        hasPassword: false,
        confirmationPhrase: "smazat účet",
        groupsRunAlone: [],
        upcomingOrganizedCount: 0,
        needsReauthentication: false,
      }),
  })
})

describe("age confirmation", () => {
  it("does not prompt visitors or confirmed accounts", () => {
    const view = renderDialog()
    expect(screen.queryByRole("dialog")).toBeNull()
    state.user = { ageConfirmedAt: "2026-11-01" }
    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <AgeConfirmationDialog />
      </QueryClientProvider>,
    )
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("requires an explicit confirmation from an unconfirmed account", async () => {
    state.user = { ageConfirmedAt: null }
    renderDialog()
    expect(screen.getByRole("dialog", { name: "Potvrď svůj věk" })).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole("button", { name: "Potvrzuji, že mi je alespoň 18 let" }),
    )
    await waitFor(() =>
      expect(state.post).toHaveBeenCalledWith("me/confirm-age", { json: { ageConfirmed: true } }),
    )
  })

  it("lets an unconfirmed user sign out instead", async () => {
    state.user = { ageConfirmedAt: null }
    renderDialog()
    await userEvent.click(screen.getByRole("button", { name: "Odhlásit se" }))
    expect(state.signOut).toHaveBeenCalledOnce()
    expect(state.post).not.toHaveBeenCalled()
  })

  it("refreshes a protected page that was blocked before confirmation", async () => {
    state.user = { ageConfirmedAt: null }
    const loadEvents = vi
      .fn()
      .mockRejectedValueOnce(new Error("AGE_CONFIRMATION_REQUIRED"))
      .mockResolvedValue("Moje akce jsou načtené")
    function MyEvents() {
      const events = useQuery({ queryKey: ["me", "events"], queryFn: loadEvents })
      return <p>{events.isError ? "Akce se nepodařilo načíst" : events.data}</p>
    }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <AgeConfirmationDialog />
        <MyEvents />
      </QueryClientProvider>,
    )
    expect(await screen.findByText("Akce se nepodařilo načíst")).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole("button", { name: "Potvrzuji, že mi je alespoň 18 let" }),
    )
    expect(await screen.findByText("Moje akce jsou načtené")).toBeInTheDocument()
  })

  it("shows a Czech explanation if confirmation fails", async () => {
    state.user = { ageConfirmedAt: null }
    state.post.mockReturnValue({ json: () => Promise.reject(new Error("network error at URL")) })
    renderDialog()
    await userEvent.click(
      screen.getByRole("button", { name: "Potvrzuji, že mi je alespoň 18 let" }),
    )
    expect(
      await screen.findByText("Potvrzení věku se nepovedlo. Zkus to prosím znovu."),
    ).toBeInTheDocument()
    expect(screen.queryByText(/network error/)).toBeNull()
  })

  it("lets someone under 18 delete the account instead (QA-A245)", async () => {
    state.user = { id: "u1", ageConfirmedAt: null }
    renderDialog()

    expect(
      await screen.findByText(
        "Není ti 18? Účet i s tvými údaji můžeš smazat. Data si předtím můžeš stáhnout.",
      ),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Smazat účet" }))
    expect(await screen.findByRole("dialog", { name: "Smazat účet?" })).toBeInTheDocument()
    expect(state.get).toHaveBeenCalledWith("me/account")
  })

  it("offers the data download the deletion asks for, right there (QA-A348)", async () => {
    state.user = { id: "u1", ageConfirmedAt: null }
    renderDialog()

    await userEvent.click(await screen.findByRole("button", { name: "Stáhnout moje data" }))
    expect(download).toHaveBeenCalled()
  })
})
