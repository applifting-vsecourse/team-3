import { useState } from "react"
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import { renderWithRouter } from "@/test/renderWithRouter"

import { premiumStatusQueryOptions } from "@/features/premium/api/premiumQueryOptions"
import { pendingPaymentsQueryOptions } from "@/features/premium/hooks/useCheckout"

import { PlusDialog } from "./PlusDialog"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { code?: string }).code,
}))

const NB = " "
const plans = {
  prices: { plus: 99, plus_year: 990, topping: 49, promotion: 199 },
  plusToppingsPerMonth: 3,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  toppingDays: 3,
  friendRequestsPerDay: { free: 3, plus: 50 },
  starterToppings: 3,
  starterPromotions: 1,
  starterMembersOnlyEvents: 3,
}
const balance = (total: number) => ({
  fromPlan: total,
  starter: 0,
  purchased: 0,
  total,
  refillsAt: null,
})
const status = (plan: "free" | "plus") => ({
  plan,
  plusValidUntil: plan === "plus" ? "2027-01-07T10:00:00.000Z" : null,
  toppings: balance(plan === "plus" ? 3 : 0),
  promotions: balance(plan === "plus" ? 1 : 0),
  starterMembersOnlyLeft: 0,
})
const answer = (body: unknown) => ({ json: () => Promise.resolve(body) })
const payment = (state: "pending" | "confirmed") => ({
  id: "p1",
  product: "plus",
  amount: 99,
  status: state,
  eventId: null,
  createdAt: "2026-12-07T10:00:00.000Z",
  confirmedAt: state === "confirmed" ? "2026-12-07T10:00:00.000Z" : null,
})

beforeEach(() => {
  api.get.mockReset().mockImplementation((url: string) => {
    if (url === "payments/gateway") return answer({ gateway: "simulated" })
    return url === "plans" ? answer(plans) : answer(status("free"))
  })
  api.post
    .mockReset()
    .mockImplementation((url: string) =>
      url === "payments"
        ? answer(payment("pending"))
        : answer({ payment: payment("confirmed"), premium: status("plus") }),
    )
})

// as the group's event form: the trigger is hidden once the plan is Plus (review #727)
function Unlockable() {
  const plan = useQuery(premiumStatusQueryOptions("u1")).data?.plan
  return (
    <PlusDialog
      viewerId="u1"
      context="membersOnly"
      isOverForm
      isTriggerHidden={plan === "plus"}
      trigger={<Button type="button">Co obsahuje Plus</Button>}
    />
  )
}

const renderDialog = ({
  onPaid = vi.fn(),
  onParentSubmit,
}: { onPaid?: () => void; onParentSubmit?: () => void } = {}) => {
  const dialog = (
    <PlusDialog
      viewerId="u1"
      context="partners"
      trigger={
        <Button
          type="button"
          variant="link"
        >
          Zobrazit tarify
        </Button>
      }
      onPaid={onPaid}
      continueLabel="Hledat dál"
    />
  )
  return renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {onParentSubmit ? (
        // the event's form holds the dialog's trigger (#354, Jen pro členy)
        <form
          onSubmit={(event) => {
            event.preventDefault()
            onParentSubmit()
          }}
        >
          {dialog}
        </form>
      ) : (
        dialog
      )}
    </QueryClientProvider>,
  )
}

const payWithTestCard = async () => {
  await userEvent.type(await screen.findByLabelText("Číslo karty *"), "4242424242424242")
  await userEvent.type(screen.getByLabelText("Platnost *"), "1234")
  await userEvent.type(screen.getByLabelText("CVC *"), "123")
  await userEvent.click(screen.getByRole("button", { name: `Zaplatit 99${NB}Kč` }))
}

describe("PlusDialog: HobbyHub Plus where a paid feature is reached (Figma T-04, PO 7. 12.)", () => {
  it("opens on the offer: the product as the title, the sentence for the place, Plus as a card", async () => {
    await renderDialog()
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))

    const dialog = await screen.findByRole("dialog", { name: "HobbyHub Plus" })
    expect(dialog).toHaveAccessibleDescription("S Plus přidáš až 50 lidí denně místo 3.")
    const card = within(dialog).getByRole("region", { name: "Tarif Plus" })
    expect(card).toHaveTextContent(/99\sKč\s+měsíčně/)
    expect(within(card).getByText("Pro organizátory")).toBeVisible()
    expect(within(card).getByText("Až 50 nových lidí denně v Najdi parťáka")).toBeVisible()
    expect(within(card).getByText("Další topování za 49 Kč, promování za 199 Kč")).toBeVisible()
    expect(within(dialog).getByRole("link", { name: "Všechny tarify" })).toHaveAttribute(
      "href",
      "/tarify",
    )
    // nothing to lose here: the same tab
    expect(within(dialog).getByRole("link", { name: "Všechny tarify" })).not.toHaveAttribute(
      "target",
    )
  })

  it("pays with the card in the dialog and goes on to „Zaplaceno“ with that payment and where it started", async () => {
    const onPaid = vi.fn()
    const { router } = await renderDialog({ onPaid })
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))
    expect(await screen.findByText(/Testovací platba, peníze se nestrhnou\./)).toBeInTheDocument()
    await userEvent.click(await screen.findByRole("button", { name: "Pořídit Plus" }))

    expect(await screen.findByRole("heading", { name: "Pořídit Plus" })).toHaveFocus()
    await payWithTestCard()

    // the result is shown where Stripe's is: the whole page, asked from the server
    await waitFor(() => expect(router.state.location.pathname).toBe("/zaplaceno"))
    expect(router.state.location.search).toEqual({ platba: "p1", odkud: "partners" })
    expect(api.post).toHaveBeenCalledWith("payments", { json: { product: "plus" } })
    expect(api.post).toHaveBeenCalledWith("payments/p1/confirm", expect.anything())
    // the old step inside the dialog is gone; the page behind isn't refreshed under it
    expect(screen.queryByRole("heading", { name: "Zaplaceno" })).not.toBeInTheDocument()
    expect(onPaid).not.toHaveBeenCalled()
  })

  describe("opened by the page's own button too, not only by its trigger (#354)", () => {
    const Page = ({ onPaid }: { onPaid?: () => void }) => {
      const [opener, setOpener] = useState<HTMLElement | null>(null)
      return (
        <>
          <button onClick={(event) => setOpener(event.currentTarget)}>Přidat</button>
          <PlusDialog
            viewerId="u1"
            context="partners"
            trigger={<Button type="button">Zobrazit tarify</Button>}
            opener={opener}
            onClose={() => setOpener(null)}
            onPaid={onPaid}
            continueLabel="Hledat dál"
          />
        </>
      )
    }
    const renderPage = (onPaid?: () => void) =>
      renderWithRouter(
        <QueryClientProvider client={new QueryClient()}>
          <Page onPaid={onPaid} />
        </QueryClientProvider>,
      )

    it("uses the same receipt and return path when opened by Přidat", async () => {
      const onPaid = vi.fn()
      const { router } = await renderPage(onPaid)
      await userEvent.click(screen.getByRole("button", { name: "Přidat" }))
      await userEvent.click(await screen.findByRole("button", { name: "Pořídit Plus" }))
      await payWithTestCard()

      await waitFor(() => expect(router.state.location.pathname).toBe("/zaplaceno"))
      expect(router.state.location.search).toEqual({ platba: "p1", odkud: "partners" })
      expect(api.post).toHaveBeenCalledWith("payments/p1/confirm", expect.anything())
      expect(onPaid).not.toHaveBeenCalled()
    })

    it("Esc gives the focus back to whichever of the two opened it", async () => {
      await renderPage()

      for (const name of ["Přidat", "Zobrazit tarify", "Přidat"]) {
        await userEvent.click(screen.getByRole("button", { name }))
        await screen.findByRole("dialog", { name: "HobbyHub Plus" })
        await userEvent.keyboard("{Escape}")

        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
        await waitFor(() => expect(screen.getByRole("button", { name })).toHaveFocus())
      }
    })
  })

  it("closed without paying, the page has nothing to refresh", async () => {
    const onPaid = vi.fn()
    await renderDialog({ onPaid })
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))
    await screen.findByRole("dialog", { name: "HobbyHub Plus" })

    await userEvent.keyboard("{Escape}")

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(onPaid).not.toHaveBeenCalled()
  })

  it("closed halfway, it opens again on the offer", async () => {
    await renderDialog()
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))
    await userEvent.click(await screen.findByRole("button", { name: "Pořídit Plus" }))
    await screen.findByRole("heading", { name: "Pořídit Plus" })

    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))

    expect(await screen.findByRole("dialog", { name: "HobbyHub Plus" })).toBeInTheDocument()
  })

  it("inside another form, paying never submits that form", async () => {
    const onParentSubmit = vi.fn()
    const { router } = await renderDialog({ onParentSubmit })
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))
    await userEvent.click(await screen.findByRole("button", { name: "Pořídit Plus" }))
    await payWithTestCard()

    await waitFor(() => expect(router.state.location.pathname).toBe("/zaplaceno"))
    expect(onParentSubmit).not.toHaveBeenCalled()
  })

  it("over an unsaved form paying opens beside it; back in this tab the feature is unlocked", async () => {
    let plan: "free" | "plus" = "free"
    api.get.mockImplementation((url: string) =>
      url === "plans" ? answer(plans) : answer(status(plan)),
    )
    const { router } = await renderWithRouter(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <Unlockable />
      </QueryClientProvider>,
    )
    await userEvent.click(await screen.findByRole("button", { name: "Co obsahuje Plus" }))
    // the form under the dialog keeps what is typed: /tarify opens beside it (review #727)
    const plansLink = await screen.findByRole("link", { name: /^Všechny tarify/ })
    expect(plansLink).toHaveAttribute("target", "_blank")
    expect(plansLink).toHaveTextContent("(otevře se v novém panelu)")
    // paying leaves the page, so it opens beside the form too, with the product only
    const buy = await screen.findByRole("link", { name: /^Pořídit Plus/ })
    expect(buy).toHaveAttribute("target", "_blank")
    expect(buy).toHaveAttribute("rel", "noopener")
    expect(buy).toHaveAttribute("href", "/platba?produkt=plus")
    expect(api.post).not.toHaveBeenCalled()
    expect(router.state.location.pathname).toBe("/")

    // paid in the other tab; coming back here reads the plan again
    plan = "plus"
    const asked = api.get.mock.calls.filter(([url]) => url !== "plans").length
    window.dispatchEvent(new Event("focus"))
    await waitFor(() =>
      expect(api.get.mock.calls.filter(([url]) => url !== "plans").length).toBeGreaterThan(asked),
    )
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(screen.queryByRole("button", { name: "Co obsahuje Plus" })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByText("Zpět k akci")).toHaveFocus())
    expect(api.post).not.toHaveBeenCalled()
  })

  it("returning before payment does not lose the next chance to unlock the form", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    let plan: "free" | "plus" = "free"
    api.get.mockImplementation((url: string) =>
      url === "plans" ? answer(plans) : answer(status(plan)),
    )
    api.post.mockImplementation(() => {
      if (api.post.mock.calls.length === 2) plan = "plus"
      return answer({ paid: plan === "plus" ? 1 : 0 })
    })
    await renderWithRouter(
      <QueryClientProvider client={client}>
        <Unlockable />
      </QueryClientProvider>,
    )
    const trigger = { name: "Co obsahuje Plus" }
    await userEvent.click(await screen.findByRole("button", trigger))
    await userEvent.click(await screen.findByRole("link", { name: /^Pořídit Plus/ }))
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    const reads = () => api.get.mock.calls.filter(([url]) => url === "premium/me").length
    const before = reads()
    window.dispatchEvent(new Event("focus"))
    await waitFor(() => expect(reads()).toBeGreaterThan(before))
    expect(screen.getByRole("button", trigger)).toBeVisible()
    window.dispatchEvent(new Event("focus"))
    await waitFor(() => expect(screen.queryByRole("button", trigger)).not.toBeInTheDocument())
    window.dispatchEvent(new Event("focus"))
    expect(api.post).toHaveBeenCalledTimes(2)
  })

  it.each(["recovered", "already paid", "unavailable"])(
    "after a purchase click, one fresh check on return and a plan refresh even if %s",
    async (result) => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
      client.setQueryData(pendingPaymentsQueryOptions("u1").queryKey, { paid: 0 })
      let plan: "free" | "plus" = "free"
      api.get.mockImplementation((url: string) =>
        url === "plans" ? answer(plans) : answer(status(plan)),
      )
      api.post.mockReturnValue({
        json: () => {
          // The receipt may already have confirmed the payment in the other tab.
          plan = "plus"
          if (result === "unavailable") return Promise.reject(new Error("offline"))
          return Promise.resolve({ paid: result === "recovered" ? 1 : 0 })
        },
      })
      const { router } = await renderWithRouter(
        <QueryClientProvider client={client}>
          <Unlockable />
        </QueryClientProvider>,
      )
      await userEvent.click(await screen.findByRole("button", { name: "Co obsahuje Plus" }))
      await userEvent.click(await screen.findByRole("link", { name: /^Pořídit Plus/ }))
      expect(api.post).not.toHaveBeenCalled()
      await userEvent.keyboard("{Escape}")
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

      window.dispatchEvent(new Event("focus"))
      await waitFor(() =>
        expect(screen.queryByRole("button", { name: "Co obsahuje Plus" })).not.toBeInTheDocument(),
      )
      window.dispatchEvent(new Event("focus"))
      expect(api.post).toHaveBeenCalledTimes(1)
      expect(api.post.mock.calls[0]?.[0]).toBe("payments/settle-pending")
      expect(router.state.location.pathname).toBe("/")
    },
  )

  it("closed while the payment runs: the page refreshes once it is paid, nobody is taken to „Zaplaceno“", async () => {
    let confirmPayment: () => void = () => undefined
    api.post.mockImplementation((url: string) =>
      url === "payments"
        ? answer(payment("pending"))
        : {
            json: () =>
              new Promise((resolve) => {
                confirmPayment = () =>
                  resolve({ payment: payment("confirmed"), premium: status("plus") })
              }),
          },
    )
    const onPaid = vi.fn()
    const { router } = await renderDialog({ onPaid })
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))
    await userEvent.click(await screen.findByRole("button", { name: "Pořídit Plus" }))
    await payWithTestCard()
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))

    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(onPaid).not.toHaveBeenCalled()
    confirmPayment()

    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1))
    expect(router.state.location.pathname).toBe("/")
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))
    expect(await screen.findByRole("dialog", { name: "HobbyHub Plus" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Zaplaceno" })).not.toBeInTheDocument()
  })
})
