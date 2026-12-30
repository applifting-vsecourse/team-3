import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { anEventDetail } from "@/features/events/test/anEvent"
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

const open = async (onClose = vi.fn(), startCard?: string) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  await renderWithRouter(
    <QueryClientProvider client={client}>
      <OpenRecap
        viewerId="u1"
        period="2026-11"
        startCard={startCard}
        isPlusSold={false}
        onClose={onClose}
      />
    </QueryClientProvider>,
  )
  return { onClose, user: userEvent.setup() }
}

// by its sentence: its title is the window's name too, there also while it loads
const intro = () => screen.findByText(/^Pár karet/)
const card = (name: string) => screen.findByRole("heading", { level: 2, name })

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
    expect(await card("Týmový hráč")).toBeVisible()
    await user.keyboard("{ArrowRight}")
    expect(await card("Listopad v číslech")).toBeVisible()
    await user.keyboard("{ArrowLeft}")
    expect(await card("Týmový hráč")).toBeVisible()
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
    expect(await card("Listopad? Gauč vyhrál 1 : 0.")).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Další karta" }))
    expect(await card("Kam teď?")).toBeVisible()
    expect(screen.getByRole("button", { name: "Jdu na akci Florbal v Karlíně" })).toBeVisible()
  })

  it("opens on the card from the address and stays open past the last one", async () => {
    answerWith(aRecap())
    const { onClose, user } = await open(vi.fn(), "share")

    expect(await card("Pochlub se")).toBeVisible()
    await user.keyboard("{ArrowRight}")
    await user.click(screen.getByRole("button", { name: "Další karta" }))
    expect(await card("Pochlub se")).toBeVisible()
    expect(onClose).not.toHaveBeenCalled()
  })

  it("remembers „Jdu“ when one comes back to the card", async () => {
    answerWith(aRecap())
    api.post.mockReturnValue({ json: () => Promise.resolve(anEventDetail({ id: "e1" })) })
    const { user } = await open(vi.fn(), "next")

    await user.click(await screen.findByRole("button", { name: "Jdu na akci Florbal v Karlíně" }))
    expect(await screen.findByText("Máš místo")).toBeVisible()
    await user.click(screen.getByRole("button", { name: "Předchozí karta" }))
    await user.click(screen.getByRole("button", { name: "Další karta" }))
    expect(await screen.findByText("Máš místo")).toBeVisible()
    expect(api.post).toHaveBeenCalledOnce()
  })

  it("offers Plus for a year without it", async () => {
    api.get.mockImplementation(() => ({
      json: () => Promise.reject(Object.assign(new Error("Plus"), { code: "PLUS_REQUIRED" })),
    }))
    await open()

    expect(await card("Celý rok na pár kartách")).toBeVisible()
    expect(screen.getByRole("button", { name: "Zjistit víc o Plus" })).toBeVisible()
  })

  it("closes with the cross", async () => {
    answerWith(aRecap())
    const { onClose, user } = await open()

    await intro()
    await user.click(screen.getByRole("button", { name: "Zavřít" }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})
