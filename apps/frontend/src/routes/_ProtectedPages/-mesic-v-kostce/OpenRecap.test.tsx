import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { recapKeys } from "@/features/recap/api/recapQueryOptions"
import type { Recap } from "@/features/recap/api/recapSchemas"
import { aCouchRecap, aRecap } from "@/features/recap/lib/aRecap"

import { OpenRecap } from "./OpenRecap"

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { code?: string } | null)?.code,
}))
// jsdom has no canvas
vi.mock("./drawRecapStory", () => ({ drawRecapStory: () => Promise.resolve(null) }))

const invite = { code: "abc", url: "/pozvanka/abc", joinedCount: 0 }
const answerWith = (recap: Recap) =>
  api.get.mockImplementation((url: string) => ({
    json: () => Promise.resolve(url.startsWith("recaps/") ? recap : invite),
  }))

const plans = {
  prices: { plus: 149, plus_year: 1490, topping: 49, promotion: 99 },
  plusToppingsPerMonth: 3,
  plusPromotionsPerMonth: 1,
  promotionDays: 3,
  promotionRadiusKm: 25,
  promotionAudienceCap: 200,
  toppingDays: 3,
  friendRequestsPerDay: { free: 3, plus: 50 },
}
const answerWithPlans = (recap: Recap) =>
  api.get.mockImplementation((url: string) => ({
    json: () =>
      Promise.resolve(url.startsWith("recaps/") ? recap : url === "plans" ? plans : invite),
  }))

const open = async (onClose = vi.fn(), startCard?: string, isPlusSold = false) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await renderWithRouter(
    <QueryClientProvider client={client}>
      <OpenRecap
        viewerId="u1"
        period="2026-11"
        startCard={startCard}
        isPlusSold={isPlusSold}
        onClose={onClose}
      />
    </QueryClientProvider>,
  )
  return { client, onClose, user: userEvent.setup() }
}

const BUDDY = /^S kým\spříště\?$/
// by its sentence: its title is the window's name too, there also while it loads
const intro = () => screen.findByRole("button", { name: "Začít" })
const card = (name: string | RegExp) => screen.findByRole("heading", { level: 2, name })

beforeEach(() => {
  api.get.mockReset()
  api.post.mockReset()
})

describe("OpenRecap", () => {
  it("goes through the cards with the buttons and the arrows", async () => {
    answerWith(aRecap())
    const { user } = await open()

    await intro()
    await user.click(screen.getByRole("button", { name: "Další karta" }))
    expect(await card("Týmový duch")).toBeVisible()
    await user.keyboard("{ArrowRight}")
    expect(await card("Listopad v číslech")).toBeVisible()
    await user.keyboard("{ArrowLeft}")
    expect(await card("Týmový duch")).toBeVisible()
  })

  it("is on the band's green, not on the dialog's light background", async () => {
    answerWith(aRecap())
    await open()

    await intro()
    // `on-hero` alone loses to the kit's `bg-background`: light text on a light window
    const story = screen.getByRole("dialog")
    expect(story).toHaveClass("bg-hero", "on-hero")
    expect(story).not.toHaveClass("bg-background")
  })

  it("leads from the persona to sharing", async () => {
    answerWith(aRecap())
    const { user } = await open()

    await intro()
    await user.click(screen.getByRole("button", { name: "Další karta" }))
    await user.click(screen.getByRole("button", { name: "Sdílet" }))
    expect(await card("Pochlub se")).toBeVisible()
    expect(await screen.findByRole("button", { name: "Zkopírovat pozvánku" })).toBeVisible()
  })

  it("jokes about a month at home and shows where to go", async () => {
    answerWith(aCouchRecap())
    const { user } = await open()

    await intro()
    await user.click(screen.getByRole("button", { name: "Další karta" }))
    expect(await card("Gauč vyhrál 1 : 0")).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Další karta" }))
    expect(await card("Kam teď?")).toBeVisible()
    expect(screen.getByRole("button", { name: "Jdu na akci Florbal v Karlíně" })).toBeVisible()
  })

  it("opens on the card from the address and stays open past the last one", async () => {
    answerWith(aRecap())
    const { onClose, user } = await open(vi.fn(), "share")

    expect(await card("Pochlub se")).toBeVisible()
    // after the story: who to go with next, which leads to Najdi parťáka
    await user.keyboard("{ArrowRight}")
    expect(await card(BUDDY)).toBeVisible()
    expect(screen.getByRole("link", { name: "Najít parťáka" })).toHaveAttribute("href", "/partaci")
    await user.click(screen.getByRole("button", { name: "Další karta" }))
    expect(await card(BUDDY)).toBeVisible()
    expect(onClose).not.toHaveBeenCalled()
  })

  it("opens without a ring on a button and still hears the arrows", async () => {
    answerWith(aRecap())
    const { user } = await open()

    await intro()
    expect(screen.getByRole("dialog")).toHaveFocus()
    await user.keyboard("{ArrowRight}")
    expect(await card("Týmový duch")).toBeVisible()
  })

  it("changes the ground with the chapter", async () => {
    answerWith(aRecap())
    await open(vi.fn(), "numbers")

    await card("Listopad v číslech")
    const story = screen.getByRole("dialog")
    expect(story).toHaveClass("bg-background", "text-foreground")
    // it would turn the button lime on cream
    expect(story).not.toHaveClass("on-hero")
  })

  it("turns the card by a swipe, not by scrolling", async () => {
    answerWith(aRecap())
    await open()

    const start = await intro()
    const swipe = (x: number, y: number) => {
      const from = [{ clientX: 300, clientY: 400 }]
      const to = [{ clientX: 300 + x, clientY: 400 + y }]
      fireEvent.touchStart(start, { touches: from, changedTouches: from })
      fireEvent.touchEnd(start, { touches: [], changedTouches: to })
    }
    swipe(-60, 200)
    expect(start).toBeVisible()
    swipe(-120, 10)
    expect(await card("Týmový duch")).toBeVisible()
  })

  it("offers to try again when there is neither the picture nor the invite", async () => {
    api.get.mockImplementation((url: string) => ({
      json: () =>
        url.startsWith("recaps/") ? Promise.resolve(aCouchRecap()) : Promise.reject(new Error()),
    }))
    await open(vi.fn(), "share")

    expect(await screen.findByRole("button", { name: "Zkusit znovu" })).toBeVisible()
    expect(screen.getByText("Obrázek se tady nepodařilo vytvořit.")).toBeVisible()
    expect(screen.queryByRole("button", { name: /Sdílet|Stáhnout|pozvánku/ })).toBeNull()
  })

  it("stays on a card when the last one goes away", async () => {
    answerWith(aRecap())
    const { client } = await open(vi.fn(), "plus", true)

    expect(await card("Co navíc s Plus")).toBeVisible()
    act(() => {
      client.setQueryData(recapKeys.one("u1", "2026-11"), aRecap({ plan: "plus" }))
    })
    expect(await card(BUDDY)).toBeVisible()
  })

  it("the last card on Free: Plus's daily limit in the ring and Free against Plus in a sentence", async () => {
    answerWithPlans(aRecap())
    await open(vi.fn(), "plus", true)

    expect(await card("Co navíc s Plus")).toBeVisible()
    expect(screen.queryByText(/1\s?240/)).toBeNull()
    expect(screen.queryByText(/měsíc zdarma|vyzkoušet/i)).toBeNull()
    expect(screen.getByText("Cena za měsíc. Plus se samo neobnoví.")).toBeVisible()
    // every number is the API's: another price or limit there shows here
    expect(await screen.findByRole("button", { name: /^Pořídit Plus za 149\sKč$/ })).toBeVisible()
    // the ring holds Plus's daily limit, not a count of people; a low phone draws only the
    // number, the words stay in the tree for a screen reader
    const ring = await screen.findByText("denně")
    expect(ring.parentElement).toHaveTextContent("až 50 denně")
    expect(ring).toHaveClass("[@media(orientation:portrait)_and_(max-height:42rem)]:sr-only")
    expect(screen.getByText("50")).not.toHaveClass(
      "[@media(orientation:portrait)_and_(max-height:42rem)]:sr-only",
    )
    expect(
      screen.getByText(
        "V Najdi parťáka můžeš denně přidat 3 lidi zdarma, s Plus až 50. K tomu každý měsíc 3 topování a 1 promování v ceně.",
      ),
    ).toBeVisible()
    expect(screen.queryByRole("table")).toBeNull()
    expect(screen.queryByText("HobbyHub Plus")).toBeNull()
  })

  it("keeps the place going back with the arrows and after Plus's dialog is closed", async () => {
    answerWithPlans(aRecap())
    const { user } = await open(vi.fn(), "plus", true)

    expect(await card("Co navíc s Plus")).toBeVisible()
    await user.keyboard("{ArrowLeft}")
    expect(await card(BUDDY)).toBeVisible()
    expect(screen.getByText(/^Florbal · 3×\sza\slistopad$/)).toBeVisible()
    await user.keyboard("{ArrowLeft}")
    expect(await card("Pochlub se")).toBeVisible()
    await user.keyboard("{ArrowRight}{ArrowRight}")
    expect(await card("Co navíc s Plus")).toBeVisible()

    await user.click(await screen.findByRole("button", { name: /^Pořídit Plus za 149\sKč$/ }))
    expect(await screen.findAllByRole("dialog")).toHaveLength(2)
    await user.keyboard("{Escape}")
    expect(await card("Co navíc s Plus")).toBeVisible()
    expect(screen.getAllByRole("dialog")).toHaveLength(1)
    await user.keyboard("{ArrowLeft}")
    expect(await card(BUDDY)).toBeVisible()
  })

  it("an organizer's card of Plus starts from the events that didn't fill", async () => {
    const organizing = { organized: 3, held: 1, people: 6, unfilled: 2, toppable: 2 }
    answerWithPlans(aRecap({ organizing }))
    await open(vi.fn(), "plus", true)

    expect(await card("Co navíc s Plus")).toBeVisible()
    expect(
      await screen.findByText(/^2 tvoje akce se nenaplnily\. S Plus máš každý měsíc 3 topování/),
    ).toBeVisible()
  })

  it("a month at home still ends with who to go with, without a number or a name", async () => {
    answerWith(aCouchRecap())
    await open(vi.fn(), "buddy")

    expect(await card("Ve dvou se jde líp")).toBeVisible()
    expect(
      screen.getByText("V Najdi parťáka potkáš lidi z okolí, které baví to samé."),
    ).toBeVisible()
    expect(screen.getByRole("link", { name: "Najít parťáka" })).toBeVisible()
  })

  it("with Plus the story ends with who to go with: no card of Plus", async () => {
    answerWith(aRecap({ plan: "plus" }))
    const { user } = await open(vi.fn(), "buddy", true)

    expect(await card(BUDDY)).toBeVisible()
    await user.keyboard("{ArrowRight}")
    expect(await card(BUDDY)).toBeVisible()
    expect(screen.queryByRole("heading", { name: "Co navíc s Plus" })).toBeNull()
  })

  it("without the plans the card of Plus says no number", async () => {
    api.get.mockImplementation((url: string) => ({
      json: () =>
        url.startsWith("recaps/") ? Promise.resolve(aRecap()) : Promise.reject(new Error("x")),
    }))
    await open(vi.fn(), "plus", true)

    expect(await card("Co navíc s Plus")).toBeVisible()
    expect(screen.queryByText("denně")).toBeNull()
    expect(
      screen.getByText(
        "S Plus přidáš v Najdi parťáka víc lidí denně a každý měsíc máš topování a promování v ceně.",
      ),
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Pořídit Plus" })).toBeVisible()
  })
})
