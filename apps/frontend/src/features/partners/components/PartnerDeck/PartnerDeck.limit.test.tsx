import { useState } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { partnersKeys } from "@/features/partners/api/partnersQueryOptions"
import { partnerPageSchema, type PartnerPage } from "@/features/partners/api/partnersSchemas"
import { PartnerDeck } from "@/features/partners/components/PartnerDeck/PartnerDeck"

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn() },
  toast: { error: vi.fn() },
}))
vi.mock("sonner", () => ({ toast }))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { data: { code: string } }).data.code,
}))
vi.mock("@/config/env", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isPremiumEnabled: true,
}))

const mockPage = (limit: Partial<PartnerPage["limit"]>, hasRequestedMe = false) => {
  const page = partnerPageSchema.parse({
    items: [
      {
        id: "tomas",
        nickname: "Tomáš Novák",
        photoKey: null,
        distanceBandKm: 5,
        sharedInterests: [{ id: "volejbal", name: "Volejbal", slug: "volejbal" }],
        otherInterests: [],
        hasRequestedMe,
        mutualFriendsCount: null,
        sharedEventsCount: 0,
      },
    ],
    nextCursor: null,
    radiusKm: 10,
    missing: [],
    hidden: false,
    limit: { left: 0, perDay: 3, resetsAt: "2026-11-28T23:00:00.000Z", plan: "free", ...limit },
  })
  api.get.mockReturnValue({ json: () => Promise.resolve(page) })
  api.post.mockReturnValue({
    json: () => Promise.resolve({ state: "friends", limit: page.limit }),
  })
  return page
}

const show = async (
  limit: Partial<PartnerPage["limit"]>,
  hasRequestedMe = false,
  client = new QueryClient(),
) => {
  mockPage(limit, hasRequestedMe)
  const onPlusOffer = vi.fn()
  await renderWithRouter(
    <QueryClientProvider client={client}>
      <PartnerDeck
        viewerId="jana"
        viewerName="Jana Nová"
        radiusKm={10}
        onWiden={vi.fn()}
        onPlusOffer={onPlusOffer}
      />
    </QueryClientProvider>,
  )
  await screen.findByRole("article")
  return onPlusOffer
}

const refusal = (code: string) =>
  Object.assign(new Error("Žádost se nepodařilo odeslat."), {
    response: { status: 429 },
    data: { code },
  })

const refuseRequest = (code: string) => {
  api.post.mockReturnValueOnce({ json: () => Promise.reject(refusal(code)) })
}

const swipe = (toX: number) => {
  const card = screen.getByRole("article").parentElement!
  fireEvent.pointerDown(card, { pointerId: 1, button: 0, clientX: 0, clientY: 0 })
  fireEvent.pointerMove(card, { pointerId: 1, clientX: toX / 2, clientY: 5 })
  fireEvent.pointerMove(card, { pointerId: 1, clientX: toX, clientY: 8 })
  fireEvent.pointerUp(card, { pointerId: 1, clientX: toX, clientY: 8 })
}

describe("Najdi parťáka: Přidat over the free limit offers Plus (#354)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("the button opens the offer, sends nothing and isn't announced as disabled", async () => {
    const onPlusOffer = await show({})
    const add = screen.getByRole("button", { name: "Přidat" })

    expect(add).toHaveAttribute("aria-disabled", "false")
    expect(add).toHaveAttribute("aria-haspopup", "dialog")
    expect(add).toHaveAccessibleDescription(/^Dnešní 3 přidání zdarma máš za sebou\./)
    await userEvent.click(add)

    expect(onPlusOffer).toHaveBeenCalledTimes(1)
    expect(api.post).not.toHaveBeenCalled()
    expect(screen.getByRole("article")).toHaveTextContent("Tomáš Novák")
  })

  it("a refill closes the offer and the next limit waits for a new click", async () => {
    const page = mockPage({})
    const client = new QueryClient()
    const refresh = (left: number) =>
      client.setQueryData(partnersKeys.deck("jana", 10), {
        pages: [{ ...page, limit: { ...page.limit, left } }],
        pageParams: [undefined],
      })
    function Page() {
      const [opener, setOpener] = useState<HTMLElement | null>(null)
      return (
        <PartnerDeck
          viewerId="jana"
          viewerName="Jana Nová"
          radiusKm={10}
          onWiden={vi.fn()}
          onPlusOffer={setOpener}
          plusUpsell={opener ? <p>Nabídka Plus</p> : null}
        />
      )
    }
    await renderWithRouter(
      <QueryClientProvider client={client}>
        <Page />
      </QueryClientProvider>,
    )
    await screen.findByRole("article")
    const add = screen.getByRole("button", { name: "Přidat" })
    await userEvent.click(add)
    expect(screen.getByText("Nabídka Plus")).toBeVisible()

    refresh(3)
    await waitFor(() => expect(add).not.toHaveAttribute("aria-haspopup"))
    expect(screen.queryByText("Nabídka Plus")).not.toBeInTheDocument()

    refresh(0)
    await waitFor(() => expect(add).toHaveAttribute("aria-haspopup", "dialog"))
    expect(screen.queryByText("Nabídka Plus")).not.toBeInTheDocument()
    await userEvent.click(add)
    expect(screen.getByText("Nabídka Plus")).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
  })

  it("another tab used the last free addition: the first refusal opens Plus and returns the card", async () => {
    const onPlusOffer = await show({ left: 1 })
    refuseRequest("FRIEND_REQUEST_DAILY_LIMIT")
    const add = screen.getByRole("button", { name: "Přidat" })

    await userEvent.click(add)

    await waitFor(() => expect(onPlusOffer).toHaveBeenCalledWith(add))
    expect(onPlusOffer).toHaveBeenCalledTimes(1)
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(toast.error).not.toHaveBeenCalled()
    expect(add).toHaveAttribute("aria-haspopup", "dialog")
    expect(screen.getByRole("article")).toBeVisible()
  })

  it("a late refusal after a refill leaves the new quota and no pending Plus offer", async () => {
    const client = new QueryClient()
    const onPlusOffer = await show({ left: 1 }, false, client)
    const pending = Promise.withResolvers<never>()
    api.post.mockReturnValueOnce({ json: () => pending.promise })

    await userEvent.click(screen.getByRole("button", { name: "Přidat" }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
    mockPage({ left: 3 })
    await client.refetchQueries({ queryKey: partnersKeys.deck("jana", 10) })
    await screen.findByText("Dnes ještě 3 přidání.")

    pending.reject(refusal("FRIEND_REQUEST_DAILY_LIMIT"))

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1))
    expect(screen.getByText("Dnes ještě 3 přidání.")).toBeVisible()
    expect(screen.getByRole("article")).toBeVisible()
    expect(onPlusOffer).not.toHaveBeenCalled()
  })

  it("a short write throttle is not a daily limit and leaves the next try available", async () => {
    const onPlusOffer = await show({ left: 1 })
    refuseRequest("RATE_LIMITED")
    const add = screen.getByRole("button", { name: "Přidat" })

    await userEvent.click(add)

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1))
    expect(onPlusOffer).not.toHaveBeenCalled()
    expect(add).not.toHaveAttribute("aria-haspopup")
    expect(screen.getByText("Dnes ještě 1 přidání.")).toBeVisible()
  })

  it("Plus reaching its daily limit on the server gets the refusal without another offer", async () => {
    const onPlusOffer = await show({ left: 1, plan: "plus", perDay: 50 })
    refuseRequest("FRIEND_REQUEST_DAILY_LIMIT")
    const add = screen.getByRole("button", { name: "Přidat" })

    await userEvent.click(add)

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1))
    expect(onPlusOffer).not.toHaveBeenCalled()
    expect(add).toHaveAttribute("aria-disabled", "true")
  })

  it("so do a swipe right and the → key, and the card stays", async () => {
    const onPlusOffer = await show({})

    swipe(160)
    expect(onPlusOffer).toHaveBeenCalledTimes(1)
    // closing the offer returns to „Přidat“, also after a swipe
    expect(onPlusOffer).toHaveBeenCalledWith(screen.getByRole("button", { name: "Přidat" }))

    screen.getByRole("button", { name: "Přidat" }).focus()
    await userEvent.keyboard("{ArrowRight}")
    expect(onPlusOffer).toHaveBeenCalledTimes(2)
    expect(api.post).not.toHaveBeenCalled()
    expect(screen.getByRole("article")).toHaveTextContent("Tomáš Novák")
  })

  it("a swipe left is still Teď ne, without an offer", async () => {
    const onPlusOffer = await show({})

    swipe(-160)

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("partners/tomas/skip"))
    expect(onPlusOffer).not.toHaveBeenCalled()
  })

  it("Plus over its own limit: nothing to offer, Přidat stays disabled", async () => {
    const onPlusOffer = await show({ plan: "plus", perDay: 50 })
    const add = screen.getByRole("button", { name: "Přidat" })

    expect(add).toHaveAttribute("aria-disabled", "true")
    expect(add).not.toHaveAttribute("aria-haspopup")
    await userEvent.click(add)

    expect(onPlusOffer).not.toHaveBeenCalled()
  })

  it("additions left, or their request waiting for me: no offer", async () => {
    const onPlusOffer = await show({}, true)

    await userEvent.click(screen.getByRole("button", { name: "Přijmout" }))

    expect(api.post).toHaveBeenCalledWith("partners/tomas/request", {
      searchParams: { intent: "accept" },
    })
    expect(onPlusOffer).not.toHaveBeenCalled()
  })
})
