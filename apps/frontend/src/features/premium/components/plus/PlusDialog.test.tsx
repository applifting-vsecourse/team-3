import { useState } from "react"
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import { renderWithRouter } from "@/test/renderWithRouter"

import { premiumStatusQueryOptions } from "@/features/premium/api/premiumQueryOptions"

import { PlusDialog } from "./PlusDialog"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { code?: string }).code,
}))

const NB = " "
const plans = {
  prices: { plus: 149, plus_year: 1490, topping: 49, promotion: 199 },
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
  amount: 149,
  status: state,
  eventId: null,
  createdAt: "2026-12-07T10:00:00.000Z",
  confirmedAt: state === "confirmed" ? "2026-12-07T10:00:00.000Z" : null,
})

beforeEach(() => {
  api.get
    .mockReset()
    .mockImplementation((url: string) => (url === "plans" ? answer(plans) : answer(status("free"))))
  api.post
    .mockReset()
    .mockImplementation((url: string) =>
      url === "payments"
        ? answer(payment("pending"))
        : answer({ payment: payment("confirmed"), premium: status("plus") }),
    )
})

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
  await userEvent.click(screen.getByRole("button", { name: `Zaplatit 149${NB}Kč` }))
}

describe("PlusDialog: HobbyHub Plus where a paid feature is reached (Figma T-04, PO 7. 12.)", () => {
  it("opens on the offer: the product as the title, the sentence for the place, Plus as a card", async () => {
    await renderDialog()
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))

    const dialog = await screen.findByRole("dialog", { name: "HobbyHub Plus" })
    expect(dialog).toHaveAccessibleDescription("S Plus přidáš až 50 lidí denně místo 3.")
    const card = within(dialog).getByRole("region", { name: "Tarif Plus" })
    expect(card).toHaveTextContent(/149\sKč\s+měsíčně/)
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

  it("pays inside the dialog, tells the page, and „Hledat dál“ closes it", async () => {
    const onPaid = vi.fn()
    await renderDialog({ onPaid })
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))
    expect(await screen.findByText(/Testovací platba, peníze se nestrhnou\./)).toBeInTheDocument()
    await userEvent.click(await screen.findByRole("button", { name: "Pořídit Plus" }))

    expect(await screen.findByRole("heading", { name: "Pořídit Plus" })).toHaveFocus()
    await payWithTestCard()

    expect(await screen.findByRole("heading", { name: "Zaplaceno" })).toHaveFocus()
    expect(screen.getByText(/Testovací platba, peníze se nestrhly\./)).toBeInTheDocument()
    // the dialog keeps its title, „Zaplaceno“ is under it (Figma T-04zd, review #727)
    expect(screen.getByRole("dialog", { name: "HobbyHub Plus" })).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith("payments", { json: { product: "plus" } })
    // the page refreshes only once the dialog closes: its refresh would remove „Zaplaceno“
    expect(onPaid).not.toHaveBeenCalled()
    expect(
      screen.getByText("Plus máš do 7. 1. 2027. Zbývají 3 topování. Zbývá 1 promování."),
    ).toBeVisible()

    await userEvent.click(screen.getByRole("button", { name: "Hledat dál" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(onPaid).toHaveBeenCalledTimes(1)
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

    it("pays the same way and tells the page it closed", async () => {
      const onPaid = vi.fn()
      await renderPage(onPaid)
      await userEvent.click(screen.getByRole("button", { name: "Přidat" }))
      await userEvent.click(await screen.findByRole("button", { name: "Pořídit Plus" }))
      await payWithTestCard()

      expect(await screen.findByRole("heading", { name: "Zaplaceno" })).toBeVisible()
      await userEvent.click(screen.getByRole("button", { name: "Hledat dál" }))
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
      expect(onPaid).toHaveBeenCalledTimes(1)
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
    await renderDialog({ onParentSubmit })
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))
    await userEvent.click(await screen.findByRole("button", { name: "Pořídit Plus" }))
    await payWithTestCard()

    expect(await screen.findByRole("heading", { name: "Zaplaceno" })).toBeInTheDocument()
    expect(onParentSubmit).not.toHaveBeenCalled()
  })

  it("paying unlocks the feature under the dialog: „Zaplaceno“ stays, the trigger goes on closing", async () => {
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
          continueLabel="Zpět k akci"
        />
      )
    }
    let plan: "free" | "plus" = "free"
    api.get.mockImplementation((url: string) =>
      url === "plans" ? answer(plans) : answer(status(plan)),
    )
    await renderWithRouter(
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
    await userEvent.click(await screen.findByRole("button", { name: "Pořídit Plus" }))
    plan = "plus"
    await payWithTestCard()

    expect(await screen.findByRole("heading", { name: "Zaplaceno" })).toBeVisible()
    // the paid status has come back and hidden the trigger, the dialog is still there
    await waitFor(() =>
      expect(api.get.mock.calls.filter(([url]) => url !== "plans").length).toBeGreaterThan(1),
    )
    expect(screen.getByRole("heading", { name: "Zaplaceno" })).toBeVisible()

    await userEvent.click(screen.getByRole("button", { name: "Zpět k akci" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(screen.queryByRole("button", { name: "Co obsahuje Plus" })).not.toBeInTheDocument()
    // the trigger is gone: the focus stays where it was, not at the top of the page
    expect(screen.getByText("Máš Plus")).toHaveFocus()
  })

  it("closed while the payment runs: the page refreshes once it is paid, the next opening is the offer", async () => {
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
    await renderDialog({ onPaid })
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))
    await userEvent.click(await screen.findByRole("button", { name: "Pořídit Plus" }))
    await payWithTestCard()
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))

    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(onPaid).not.toHaveBeenCalled()
    confirmPayment()

    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1))
    await userEvent.click(screen.getByRole("button", { name: "Zobrazit tarify" }))
    expect(await screen.findByRole("dialog", { name: "HobbyHub Plus" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Zaplaceno" })).not.toBeInTheDocument()
  })
})
