import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { ConfirmLeaveDialog } from "@/components/ConfirmLeaveDialog/ConfirmLeaveDialog"
import { useConfirmLeave } from "@/hooks/useConfirmLeave"
import { renderWithRouter } from "@/test/renderWithRouter"

import { useSignOut } from "./useSignOut"

const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }))
vi.mock("@/features/auth/lib/auth-client", () => ({ authClient: { signOut } }))

/** A rating page with unsaved ratings, and „Odhlásit se“ from the header menu. */
function UnsavedPage() {
  const guard = useConfirmLeave(true)
  const signOutMutation = useSignOut()
  return (
    <>
      <button
        type="button"
        onClick={() => signOutMutation.mutate()}
      >
        Odhlásit se
      </button>
      <ConfirmLeaveDialog
        guard={guard}
        description="Neuložená hodnocení se ztratí."
      />
    </>
  )
}

describe("useSignOut", () => {
  it("signs out straight to the login, without „Odejít bez uložení?“ it couldn't keep (#332)", async () => {
    signOut.mockResolvedValue({})
    const user = userEvent.setup()
    const { router } = await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <UnsavedPage />
      </QueryClientProvider>,
      { url: "/akce/e1/hodnoceni-ucastniku" },
    )

    await user.click(screen.getByRole("button", { name: "Odhlásit se" }))

    await waitFor(() => expect(router.state.location.pathname).toBe("/login"))
    expect(signOut).toHaveBeenCalledOnce()
    expect(screen.queryByRole("dialog", { name: "Odejít bez uložení?" })).not.toBeInTheDocument()
  })

  it("a refused sign-out stays where it was and fails, the person is still signed in (QA-A148)", async () => {
    signOut.mockResolvedValue({ error: { status: 500, message: "Internal" } })
    const user = userEvent.setup()
    const { router } = await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <UnsavedPage />
      </QueryClientProvider>,
      { url: "/akce/e1/hodnoceni-ucastniku" },
    )

    await user.click(screen.getByRole("button", { name: "Odhlásit se" }))

    await waitFor(() => expect(signOut).toHaveBeenCalledOnce())
    expect(router.state.location.pathname).toBe("/akce/e1/hodnoceni-ucastniku")
  })
})
