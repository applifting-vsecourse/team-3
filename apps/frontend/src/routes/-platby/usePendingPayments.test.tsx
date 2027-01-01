import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { partnersKeys } from "@/features/partners/api/partnersQueryOptions"
import { premiumKeys } from "@/features/premium/api/premiumQueryOptions"

import { RECOVERED_MESSAGE, usePendingPayments } from "./usePendingPayments"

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
    [
      "straight back on „Zaplaceno“, which asks about its payment itself",
      "/zaplaceno?platba=p1&odkud=plans",
    ],
    ["back from a cancelled payment", "/tarify?platba=zrusena"],
    ["back from a cancelled payment in an event's dialog", "/akce/e1?topovat=1&platba=zrusena"],
  ])("asks nothing %s", async (_, url) => {
    api.post.mockReturnValue(answer({ paid: 1 }))
    const { router } = await run(verified, { url })
    // nor later on the same visit, once the address changed
    await act(() => router.navigate({ to: "/moje" }))

    expect(api.post).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })
})
