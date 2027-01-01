import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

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
  starterToppings: 3,
  starterPromotions: 1,
  starterMembersOnlyEvents: 3,
}
const answerWithPlans = (recap: Recap) =>
  api.get.mockImplementation((url: string) => ({
    json: () =>
      Promise.resolve(url.startsWith("recaps/") ? recap : url === "plans" ? plans : invite),
  }))

const open = async (
  onClose = vi.fn(),
  startCard?: string,
  isPlusSold = false,
  period = "2026-11",
) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await renderWithRouter(
    <QueryClientProvider client={client}>
      <OpenRecap
        viewerId="u1"
        period={period}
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

afterEach(() => {
  vi.useRealTimers()
})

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

  it("continues the story without offering to share early", async () => {
    answerWith(aRecap())
    const { user } = await open()

    await intro()
    await user.click(screen.getByRole("button", { name: "Další karta" }))
    expect(screen.queryByRole("button", { name: "Sdílet" })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Pokračovat" }))
    expect(await card("Listopad v číslech")).toBeVisible()
  })

  it("jokes about a month at home and shows where to go", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"))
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
    await user.keyboard("{ArrowRight}")
    expect(await card("Pochlub se")).toBeVisible()
    expect(await screen.findByRole("button", { name: "Zkopírovat pozvánku" })).toBeVisible()
    await user.keyboard("{ArrowLeft}")
    expect(await card(BUDDY)).toBeVisible()
    expect(screen.getByRole("link", { name: "Najít parťáka" })).toHaveAttribute("href", "/partaci")
    await user.click(screen.getByRole("button", { name: "Další karta" }))
    expect(await card("Pochlub se")).toBeVisible()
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
    expect(screen.getByText("Akce s tvojí potvrzenou účastí")).toBeVisible()
    const story = screen.getByRole("dialog")
    expect(story).toHaveClass("bg-background", "text-foreground")
    // it would turn the button lime on cream
    expect(story).not.toHaveClass("on-hero")
  })

  it("labels the annual chart as confirmed attendance and links to the busiest month", async () => {
    answerWith(
      aRecap({
        kind: "year",
        period: "2026",
        days: null,
        byMonth: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0],
      }),
    )
    await open(vi.fn(), "year", false, "2026")

    await card("Měsíc po měsíci")
    expect(screen.getByText("Akce s tvojí potvrzenou účastí")).toBeVisible()
    expect(screen.getByRole("list", { name: /potvrzenou účastí/ }).children).toHaveLength(12)
    expect(screen.getByRole("link", { name: "Otevřít listopad" })).toHaveAttribute(
      "href",
      "/mesic-v-kostce/2026-11",
    )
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

  it("stays on a card when the benefits go away", async () => {
    answerWith(aRecap())
    const { client } = await open(vi.fn(), "plus", true)

    expect(await card("Koho oslovíš příště?")).toBeVisible()
    act(() => {
      client.setQueryData(recapKeys.one("u1", "2026-11"), aRecap({ plan: "plus" }))
    })
    expect(await card("Pochlub se")).toBeVisible()
  })

  it("the last benefit on Free: Plus's daily limit in the ring and Free against Plus in a sentence", async () => {
    answerWithPlans(aRecap())
    await open(vi.fn(), "plus", true)

    expect(await card("Koho oslovíš příště?")).toBeVisible()
    expect(screen.queryByText(/1\s?240/)).toBeNull()
    expect(screen.queryByText(/měsíc zdarma|vyzkoušet/i)).toBeNull()
    expect(screen.getByText("Cena za měsíc. Tarif Plus se sám neobnoví.")).toBeVisible()
    expect(screen.getByRole("button", { name: "Pokračovat ke sdílení" })).toHaveAttribute(
      "data-variant",
      "outline",
    )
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
        "Na akcích se s tebou potkalo 5 lidí. V Najdi parťáka můžeš denně oslovit 3 lidi zdarma, s Plus až 50.",
      ),
    ).toBeVisible()
    expect(screen.queryByRole("table")).toBeNull()
    expect(screen.queryByText("HobbyHub Plus")).toBeNull()
  })

  it("keeps the place going back with the arrows and after Plus's dialog is closed", async () => {
    answerWithPlans(aRecap())
    const { user } = await open(vi.fn(), "plus", true)

    expect(await card("Koho oslovíš příště?")).toBeVisible()
    await user.keyboard("{ArrowLeft}")
    expect(await card("Příště jen s vaší partou?")).toBeVisible()
    await user.keyboard("{ArrowRight}")
    expect(await card("Koho oslovíš příště?")).toBeVisible()
    await user.click(await screen.findByRole("button", { name: /^Pořídit Plus za 149\sKč$/ }))
    expect(await screen.findAllByRole("dialog")).toHaveLength(2)
    await user.keyboard("{Escape}")
    expect(await card("Koho oslovíš příště?")).toBeVisible()
    expect(screen.getAllByRole("dialog")).toHaveLength(1)
    await user.click(screen.getByRole("button", { name: "Pokračovat ke sdílení" }))
    expect(await card("Pochlub se")).toBeVisible()
  })

  it("separates the personal examples from the offer and can skip to free sharing", async () => {
    const organizing = { organized: 3, held: 1, people: 6, unfilled: 2, toppable: 2 }
    answerWithPlans(aRecap({ organizing }))
    const { user } = await open(vi.fn(), "buddy", true)
    expect(await card(BUDDY)).toBeVisible()
    expect(screen.getByText(/^Florbal · 3×\sza\slistopad$/)).toBeVisible()
    await user.keyboard("{ArrowRight}")
    expect(await screen.findByText(/^2 tvoje akce se nenaplnily.*3× měsíčně/)).toBeVisible()
    expect(screen.getByText("Top")).toHaveClass("border", "border-primary-edge")
    expect(screen.getByRole("button", { name: "Přeskočit" })).toHaveAttribute(
      "data-variant",
      "outline",
    )
    expect(screen.queryByRole("button", { name: /Pořídit/ })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Další výhoda" }))
    expect(await screen.findByText(/1× měsíčně.*25 km.*její aktivitu v zájmech/)).toBeVisible()
    expect(
      screen.getByRole("dialog").querySelectorAll(".border-primary-edge.bg-primary"),
    ).toHaveLength(3)
    expect(screen.queryByRole("button", { name: /Pořídit/ })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Další výhoda" }))
    expect(await card("Příště jen s vaší partou?")).toBeVisible()
    expect(screen.getByText(/jen pro členy.*ani na mapě/)).toBeVisible()
    expect(screen.queryByRole("button", { name: /Pořídit/ })).toBeNull()
    await user.click(screen.getByRole("button", { name: "Další výhoda" }))
    expect(await card("Koho oslovíš příště?")).toBeVisible()
    await user.keyboard("{ArrowLeft}")
    await user.click(screen.getByRole("button", { name: "Přeskočit" }))
    expect(await card("Pochlub se")).toBeVisible()
    expect(api.post).not.toHaveBeenCalled()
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

  it("with Plus the story ends with sharing: no card of Plus", async () => {
    answerWith(aRecap({ plan: "plus" }))
    const { user } = await open(vi.fn(), "buddy", true)

    expect(await card(BUDDY)).toBeVisible()
    await user.keyboard("{ArrowRight}")
    expect(await card("Pochlub se")).toBeVisible()
    expect(screen.queryByRole("heading", { name: "Koho oslovíš příště?" })).toBeNull()
  })

  it("without the plans no limits are claimed", async () => {
    api.get.mockImplementation((url: string) => ({
      json: () =>
        url.startsWith("recaps/") ? Promise.resolve(aRecap()) : Promise.reject(new Error("x")),
    }))
    await open(vi.fn(), "plus", true)

    expect(await card("Koho oslovíš příště?")).toBeVisible()
    expect(screen.queryByText("denně")).toBeNull()
    expect(
      screen.getByText(
        "Na akcích se s tebou potkalo 5 lidí. S Plus můžeš v Najdi parťáka každý den oslovit víc lidí.",
      ),
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "Pořídit Plus" })).toBeVisible()
  })
})
