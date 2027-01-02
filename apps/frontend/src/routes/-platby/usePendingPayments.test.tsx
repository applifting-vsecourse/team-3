import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { partnersKeys } from "@/features/partners/api/partnersQueryOptions"
import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"
import { SETTLE_KEY } from "@/features/premium/hooks/useCheckout"

import { AFTER_CANCELLED_MS, RECOVERED_MESSAGE, usePendingPayments } from "./usePendingPayments"

const { api, toast } = vi.hoisted(() => ({ api: { post: vi.fn() }, toast: vi.fn() }))
vi.mock("@/lib/api-client", () => ({ api }))
vi.mock("sonner", () => ({ toast }))

const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })
const verified = { id: "u1", emailVerified: true, ageConfirmedAt: "2026-01-01T00:00:00.000Z" }

type Viewer = Parameters<typeof usePendingPayments>[0]
function Probe({ viewer, isEnabled }: { viewer: Viewer; isEnabled: boolean }) {
  usePendingPayments(viewer, isEnabled)
  return null
}

const run = async (
  viewer: Viewer = verified,
  { url = "/moje", isEnabled = true }: { url?: string; isEnabled?: boolean } = {},
) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const invalidate = vi.spyOn(client, "invalidateQueries")
  const view = await renderWithRouter(
    <QueryClientProvider client={client}>
      <Probe
        viewer={viewer}
        isEnabled={isEnabled}
      />
    </QueryClientProvider>,
    { url },
  )
  return { client, invalidate, ...view }
}

beforeEach(() => {
  api.post.mockReset().mockReturnValue(answer({ paid: 0 }))
  toast.mockReset()
})
afterEach(() => vi.useRealTimers())

describe("usePendingPayments", () => {
  it("a payment left at Stripe turned out paid: the plan and the partners' limit are read again, said once", async () => {
    api.post.mockReturnValue(answer({ paid: 1 }))
    const { client, invalidate, rerender } = await run()

    await waitFor(() => expect(toast).toHaveBeenCalledWith(RECOVERED_MESSAGE, expect.anything()))
    expect(api.post).toHaveBeenCalledTimes(1)
    // it names no payment: the server looks at the signed-in payer's own
    expect(api.post).toHaveBeenCalledWith("payments/settle-pending", { timeout: 30000 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: premiumKeys.all() })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: partnersKeys.all() })

    // rendering again repeats neither the question nor the sentence
    rerender(
      <QueryClientProvider client={client}>
        <Probe
          viewer={{ ...verified }}
          isEnabled
        />
      </QueryClientProvider>,
    )
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledTimes(1)
  })

  it("nothing turned out paid (none waiting, or only cancelled ones): silence, nothing refreshed", async () => {
    const { invalidate } = await run()

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    expect(toast).not.toHaveBeenCalled()
    expect(invalidate).not.toHaveBeenCalled()
  })

  it("a failure is silent too", async () => {
    api.post.mockReturnValue({ json: () => Promise.reject(new Error("offline")) })
    await run()

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    expect(toast).not.toHaveBeenCalled()
  })

  it.each([
    ["a visitor", null],
    ["an e-mail not verified", { ...verified, emailVerified: false }],
    ["the age not confirmed", { ...verified, ageConfirmedAt: null }],
  ] as const)("asks nothing for %s: the API would refuse", async (_, viewer) => {
    await run(viewer)

    expect(api.post).not.toHaveBeenCalled()
  })

  it("asks nothing with the paid plan off", async () => {
    await run(verified, { isEnabled: false })

    expect(api.post).not.toHaveBeenCalled()
  })

  it.each([
    ["„Zaplaceno“", "/zaplaceno?platba=p2&odkud=plans"],
    ["a cancelled payment", "/tarify?platba=zrusena"],
    ["a cancelled payment in an event's dialog", "/akce/e1?topovat=1&platba=zrusena"],
  ])("back from Stripe on %s: an earlier payment is checked once that is left", async (_, url) => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    api.post.mockReturnValue(answer({ paid: 1 }))
    const { router, invalidate } = await run(verified, { url })
    expect(api.post).not.toHaveBeenCalled()

    await act(() => router.navigate({ to: "/moje" }))
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: premiumKeys.all() }))
    // the plan is right at once; the sentence lets „Platba se nedokončila“ be read first
    expect(toast).toHaveBeenCalledTimes(url.includes("zrusena") ? 0 : 1)
    act(() => {
      vi.advanceTimersByTime(AFTER_CANCELLED_MS)
    })
    expect(toast).toHaveBeenCalledExactlyOnceWith(RECOVERED_MESSAGE, expect.anything())

    // moving on, or through „Zaplaceno“ again (the simulated card), asks nothing more
    await act(() => router.navigate({ to: "/zaplaceno" }))
    await act(() => router.navigate({ to: "/moje" }))
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledTimes(1)
  })

  it("only the cancelled payment was waiting: nothing is said to be confirmed", async () => {
    const { router } = await run(verified, { url: "/tarify?platba=zrusena" })
    await act(() => router.navigate({ to: "/tarify", replace: true }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    expect(toast).not.toHaveBeenCalled()
  })

  it("„Zaplaceno“ left while its payment is still being confirmed: the check waits for the answer", async () => {
    const { client, router } = await run(verified, { url: "/zaplaceno?platba=p2" })
    let confirm: (value: unknown) => void = () => undefined
    const settling = client.fetchQuery({
      queryKey: [...SETTLE_KEY, "p2", "u1"],
      queryFn: () => new Promise((resolve) => (confirm = resolve)),
    })
    await act(() => router.navigate({ to: "/moje" }))
    expect(api.post).not.toHaveBeenCalled()

    await act(async () => {
      confirm({ state: "paid" })
      await settling
    })
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
  })

  it("signed out on the way: nobody's payments are checked", async () => {
    const { client, router, rerender } = await run(verified, { url: "/zaplaceno?platba=p2" })
    rerender(
      <QueryClientProvider client={client}>
        <Probe
          viewer={null}
          isEnabled
        />
      </QueryClientProvider>,
    )
    await act(() => router.navigate({ to: "/moje" }))
    expect(api.post).not.toHaveBeenCalled()
  })
})
