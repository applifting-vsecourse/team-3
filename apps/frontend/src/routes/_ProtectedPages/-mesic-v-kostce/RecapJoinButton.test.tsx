import { useState } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { eventKeys } from "@/features/events/api/eventsQueryOptions"
import { anEventDetail } from "@/features/events/test/anEvent"
import { aRecap } from "@/features/recap/lib/aRecap"

import { RecapJoinButton } from "./RecapJoinButton"

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn() },
  toast: { error: vi.fn() },
}))
vi.mock("sonner", () => ({ toast }))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { code?: string } | null)?.code,
}))

const [event] = aRecap().next
type Mine = ReturnType<typeof anEventDetail>["myParticipation"]
const detail = (myParticipation: Mine) => anEventDetail({ id: "e1", myParticipation })
const answer = (result: () => Promise<unknown>) => api.post.mockReturnValue({ json: result })

/** The card goes away and comes back, as with another card, the event's page or the cross. */
function Card() {
  const [isOpen, setIsOpen] = useState(true)
  return (
    <>
      <button onClick={() => setIsOpen(!isOpen)}>přepnout</button>
      {isOpen ? (
        <RecapJoinButton
          event={event!}
          viewerId="u1"
        />
      ) : null}
    </>
  )
}

const open = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await renderWithRouter(
    <QueryClientProvider client={client}>
      <Card />
    </QueryClientProvider>,
  )
  const user = userEvent.setup()
  const leaveAndReturn = async () => {
    await user.click(screen.getByRole("button", { name: "přepnout" }))
    await user.click(screen.getByRole("button", { name: "přepnout" }))
  }
  return { client, user, leaveAndReturn }
}
const going = () => screen.findByRole("button", { name: "Jdu na akci Florbal v Karlíně" })
const toDetail = () => screen.findByRole("link", { name: "Podívat se na akci Florbal v Karlíně" })

beforeEach(() => {
  api.post.mockReset()
  toast.error.mockReset()
})

describe("RecapJoinButton", () => {
  it("says there is a place only with an approved one, and keeps saying it", async () => {
    answer(() => Promise.resolve(detail("approved")))
    const { user, leaveAndReturn } = await open()

    await user.click(await going())
    expect(await screen.findByText("Máš místo")).toBeVisible()
    await leaveAndReturn()
    expect(screen.getByText("Máš místo")).toBeVisible()
    expect(api.post).toHaveBeenCalledOnce()
  })

  it("waits for approval when the organizer turned it on meanwhile", async () => {
    answer(() => Promise.resolve(detail("pending")))
    const { user, leaveAndReturn } = await open()

    await user.click(await going())
    expect(await screen.findByText("Čeká na schválení")).toBeVisible()
    await leaveAndReturn()
    expect(screen.getByText("Čeká na schválení")).toBeVisible()
    expect(screen.queryByText("Máš místo")).toBeNull()
  })

  it("doesn't send twice, not even after leaving the card halfway", async () => {
    let finish: (event: unknown) => void = vi.fn()
    answer(() => new Promise((resolve) => (finish = resolve)))
    const { user, leaveAndReturn } = await open()

    await user.dblClick(await going())
    await leaveAndReturn()
    const button = await going()
    expect(button).toHaveAttribute("aria-disabled", "true")
    await user.click(button)
    expect(api.post).toHaveBeenCalledOnce()
    act(() => finish(detail("approved")))
    expect(await screen.findByText("Máš místo")).toBeVisible()
  })

  it("leads to the event after a refusal", async () => {
    answer(() => Promise.reject(Object.assign(new Error("Akce je plná."), { code: "EVENT_FULL" })))
    const { user, leaveAndReturn } = await open()

    await user.click(await going())
    expect(await toDetail()).toBeVisible()
    expect(toast.error).toHaveBeenCalledWith("Akce je plná.")
    await leaveAndReturn()
    expect(await toDetail()).toBeVisible()
  })

  it("can be tried again when only the connection failed", async () => {
    answer(() => Promise.reject(new Error("Nepodařilo se spojit se serverem.")))
    const { user } = await open()

    await user.click(await going())
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    answer(() => Promise.resolve(detail("approved")))
    await user.click(await going())
    expect(await screen.findByText("Máš místo")).toBeVisible()
  })

  it("follows what happened on the event's page", async () => {
    answer(() => Promise.resolve(detail("approved")))
    const { client, user } = await open()
    const see = (mine: Mine) =>
      act(() => {
        client.setQueryData(eventKeys.detail("e1", "u1"), detail(mine))
      })

    await user.click(await going())
    await screen.findByText("Máš místo")
    see(null)
    expect(await going()).toBeVisible()
    see("removed")
    expect(await toDetail()).toBeVisible()
  })
})
