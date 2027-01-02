import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { Partner, PartnerPage } from "@/features/partners/api/partnersSchemas"
import { PartnerDeck } from "@/features/partners/components/PartnerDeck/PartnerDeck"

const { api, toast } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn(), patch: vi.fn() },
  toast: { error: vi.fn(), success: vi.fn() },
}))
vi.mock("@/lib/api-client", () => ({
  api,
  apiErrorCode: (error: unknown) => (error as { code?: string }).code,
}))
vi.mock("sonner", () => ({ toast }))

const partner = (id: string, name: string, changes: Partial<Partner> = {}): Partner => ({
  id,
  nickname: name,
  photoKey: null,
  distanceBandKm: 5,
  sharedInterests: [{ id: "volejbal", name: "Volejbal", slug: "volejbal" }],
  otherInterests: [{ id: "beh", name: "Běh", slug: "beh" }],
  hasRequestedMe: false,
  mutualFriendsCount: null,
  sharedEventsCount: 0,
  ...changes,
})
const TOMAS = partner("tomas", "Tomáš Novák")
const PETRA = partner("petra", "Petra Malá", { distanceBandKm: 2 })
const limit = (left: number): PartnerPage["limit"] => ({
  left,
  perDay: 20,
  resetsAt: "2026-11-28T23:00:00.000Z",
  plan: "free",
})
const page = (changes: Partial<PartnerPage> = {}): PartnerPage => ({
  items: [TOMAS, PETRA],
  nextCursor: null,
  radiusKm: 10,
  missing: [],
  hidden: false,
  limit: limit(20),
  ...changes,
})
const asJson = (body: unknown) => ({ json: () => Promise.resolve(body) })
const refusal = (message: string) => ({ json: () => Promise.reject(new Error(message)) })
// as ky's HTTPError: the request itself rejects, and so does reading its body
const refused = (status: number, message: string, code?: string) => {
  const error = Object.assign(new Error(message), { response: { status }, code })
  const answer = Promise.reject(error)
  answer.catch(() => undefined)
  return Object.assign(answer, { json: () => answer })
}

const show = async (data: PartnerPage | PartnerPage[] = page(), onWiden = vi.fn()) => {
  const pages = Array.isArray(data) ? data : [data]
  api.get.mockImplementation((_path: string, options: { searchParams: { cursor?: string } }) =>
    asJson(options.searchParams.cursor ? pages[1] : pages[0]),
  )
  api.post.mockImplementation((path: string) =>
    path.endsWith("/request")
      ? asJson({ state: "outgoing", limit: limit(19) })
      : { json: () => Promise.resolve(undefined) },
  )
  api.delete.mockReturnValue({ json: () => Promise.resolve(undefined) })
  const result = await renderWithRouter(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PartnerDeck
        viewerId="jana"
        viewerName="Jana Nová"
        radiusKm={10}
        onWiden={onWiden}
      />
    </QueryClientProvider>,
  )
  await screen.findByRole("article")
  return result
}

const topName = () => within(screen.getByRole("article")).getByRole("heading", { level: 3 })
const status = () => screen.getAllByRole("status").find((element) => element.textContent)

describe("Najdi parťáka: the deck (#84)", () => {
  beforeEach(() => vi.clearAllMocks())

  it("shows the best fit with public data only: name to the profile, the distance band, the interests", async () => {
    await show()

    const card = screen.getByRole("article", { name: "Tomáš Novák" })
    expect(within(card).getByRole("link", { name: "Tomáš Novák" })).toHaveAttribute(
      "href",
      "/uzivatele/tomas",
    )
    expect(within(card).getByText("asi 5 km")).toBeInTheDocument()
    expect(within(card).getByText("Oba vás baví")).toBeInTheDocument()
    expect(within(card).getByRole("list", { name: "Oba vás baví" })).toHaveTextContent("Volejbal")
    expect(within(card).getByRole("list", { name: "Další zájmy" })).toHaveTextContent("Běh")
    // the card under it is only a picture
    expect(screen.getAllByRole("article")).toHaveLength(1)
  })

  it("Teď ne skips: sent at once, the next one comes up, focus stays on the button", async () => {
    const user = userEvent.setup()
    await show()

    const skip = screen.getByRole("button", { name: "Teď ne" })
    await user.click(skip)

    expect(api.post).toHaveBeenCalledWith("partners/tomas/skip")
    await waitFor(() => expect(topName()).toHaveTextContent("Petra Malá"))
    expect(skip).toHaveFocus()
    expect(status()).toHaveTextContent("Přeskočeno. Další: Petra Malá, do 2 km, 1 společný zájem.")
  })

  it("the live region reads the next one's mutual friends, never who (#473)", async () => {
    const user = userEvent.setup()
    await show(page({ items: [TOMAS, { ...PETRA, mutualFriendsCount: 3 }] }))

    await user.click(screen.getByRole("button", { name: "Teď ne" }))

    await waitFor(() =>
      expect(status()).toHaveTextContent(
        "Přeskočeno. Další: Petra Malá, do 2 km, 1 společný zájem, 3 společní přátelé.",
      ),
    )
    expect(within(screen.getByRole("article")).getByText("3 společní přátelé")).toBeInTheDocument()
  })

  it("Vrátit brings back the last skip and forgets it on the server", async () => {
    const user = userEvent.setup()
    await show()
    // nothing to bring back yet, so no button
    expect(screen.queryByRole("button", { name: "Vrátit předchozí" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Teď ne" }))
    await waitFor(() => expect(topName()).toHaveTextContent("Petra Malá"))
    await user.click(screen.getByRole("button", { name: "Vrátit předchozí" }))

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith("partners/tomas/skip"))
    expect(topName()).toHaveTextContent("Tomáš Novák")
    expect(screen.queryByRole("button", { name: "Vrátit předchozí" })).not.toBeInTheDocument()
    // the button is gone, the focus isn't: the arrow keys keep working
    expect(screen.getByRole("button", { name: "Teď ne" })).toHaveFocus()
    expect(status()).toHaveTextContent("Vráceno: Tomáš Novák.")
  })

  it("Přidat sends the friendship request and announces it", async () => {
    const user = userEvent.setup()
    await show()

    await user.click(screen.getByRole("button", { name: "Přidat" }))

    expect(api.post).toHaveBeenCalledWith("partners/tomas/request")
    await waitFor(() =>
      expect(status()).toHaveTextContent("Žádost odeslána: Tomáš Novák. Další: Petra Malá"),
    )
    expect(topName()).toHaveTextContent("Petra Malá")
  })

  // review #472: a failed request's toast would cover „Přidat“, the button to try again
  // jsdom has no layout: the upright card (below lg) is taller than a low window
  it("the action bar sticks to the bottom below lg, over the navigation only where there is one", async () => {
    await show()

    const bar = (await screen.findByRole("button", { name: /Přidat/ })).closest(
      "[data-toast-clear]",
    )
    expect(bar).toHaveClass("max-lg:sticky", "max-md:bottom-16", "md:max-lg:bottom-0")
  })

  it("the action bar keeps toasts above it (data-toast-clear)", async () => {
    await show()

    const add = await screen.findByRole("button", { name: "Přidat" })
    expect(add.closest("[data-toast-clear]")).not.toBeNull()
    expect(
      screen.getByRole("button", { name: /Teď ne/ }).closest("[data-toast-clear]"),
    ).not.toBeNull()
  })

  it("the arrow keys do the same while focus is in the deck", async () => {
    const user = userEvent.setup()
    await show()

    screen.getByRole("button", { name: "Teď ne" }).focus()
    await user.keyboard("{ArrowLeft}")
    expect(api.post).toHaveBeenCalledWith("partners/tomas/skip")
    await waitFor(() => expect(topName()).toHaveTextContent("Petra Malá"))

    await user.keyboard("{Backspace}")
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith("partners/tomas/skip"))
    expect(topName()).toHaveTextContent("Tomáš Novák")

    // a second commit waits out the lock that stops a double press from skipping two people
    await new Promise((resolve) => setTimeout(resolve, 250))
    await user.keyboard("{ArrowRight}")
    expect(api.post).toHaveBeenCalledWith("partners/tomas/request")
  })

  it("Vrátit waits for a skip still on its way, so the skip can't land after it", async () => {
    const user = userEvent.setup()
    await show()
    let answerSkip = () => undefined as void
    // the skip answers with no body: the request itself is what is awaited
    api.post.mockReturnValueOnce(
      new Promise<undefined>((resolve) => {
        answerSkip = () => resolve(undefined)
      }),
    )

    await user.click(screen.getByRole("button", { name: "Teď ne" }))
    await user.click(screen.getByRole("button", { name: "Vrátit předchozí" }))
    expect(api.delete).not.toHaveBeenCalled()

    answerSkip()
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith("partners/tomas/skip"))
  })

  it("the day's limit from the server stops Přidat, also when the count was off", async () => {
    const user = userEvent.setup()
    await show()
    api.post.mockReturnValue({
      json: () =>
        Promise.reject(
          Object.assign(new Error("Na dnešek máš přidáno dost. Další lidi můžeš přidat zítra."), {
            response: { status: 429 },
          }),
        ),
    })

    await user.click(screen.getByRole("button", { name: "Přidat" }))

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Přidat" })).toHaveAttribute(
        "aria-disabled",
        "true",
      ),
    )
    expect(topName()).toHaveTextContent("Tomáš Novák")
  })

  it("a double press skips one person, not two", async () => {
    const user = userEvent.setup()
    await show()

    await user.dblClick(screen.getByRole("button", { name: "Teď ne" }))

    expect(api.post).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(topName()).toHaveTextContent("Petra Malá"))
  })

  it("a swipe right is Přidat, a short drag springs back and does nothing", async () => {
    await show()
    const card = screen.getByRole("article").parentElement!

    fireEvent.pointerDown(card, { pointerId: 1, button: 0, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 4, clientY: 1 })
    fireEvent.pointerUp(card, { pointerId: 1, clientX: 4, clientY: 1 })
    expect(topName()).toHaveTextContent("Tomáš Novák")

    fireEvent.pointerDown(card, { pointerId: 2, button: 0, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(card, { pointerId: 2, clientX: 60, clientY: 5 })
    fireEvent.pointerMove(card, { pointerId: 2, clientX: 160, clientY: 8 })
    fireEvent.pointerUp(card, { pointerId: 2, clientX: 160, clientY: 8 })

    await waitFor(() => expect(api.post).toHaveBeenCalledWith("partners/tomas/request"))
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it("their request waiting for me: Přijmout is the match, with the way to a common event", async () => {
    const user = userEvent.setup()
    await show(page({ items: [partner("eva", "Eva Horáková", { hasRequestedMe: true })] }))
    api.post.mockReturnValue(asJson({ state: "friends", limit: limit(20) }))

    expect(screen.getByText("Posílá ti žádost")).toBeInTheDocument()
    expect(screen.getByText("Přijetí žádosti se do přidání nepočítá.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Přidat" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Přijmout" }))
    expect(api.post).toHaveBeenCalledWith("partners/eva/request", {
      searchParams: { intent: "accept" },
    })

    const dialog = await screen.findByRole("dialog", { name: "Je to shoda!" })
    expect(dialog).toHaveTextContent(
      "Eva Horáková tě chce taky přidat. Teď jste přátelé a uvidíte navzájem, kam chodíte.",
    )
    expect(within(dialog).getByRole("link", { name: "Najít společnou akci" })).toHaveAttribute(
      "href",
      expect.stringContaining("aktivita=volejbal"),
    )
    expect(within(dialog).getByRole("link", { name: "Zobrazit profil" })).toHaveAttribute(
      "href",
      "/uzivatele/eva",
    )
    await user.click(within(dialog).getByRole("button", { name: "Hledat dál" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    // the last card is gone: the focus goes to what the page says now
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "V okolí 10 km teď nikdo další není." }),
      ).toHaveFocus(),
    )
  })

  it("Přijmout on a request withdrawn meanwhile sends none of mine: the card stays, now with Přidat", async () => {
    const user = userEvent.setup()
    await show(page({ items: [partner("eva", "Eva Horáková", { hasRequestedMe: true }), PETRA] }))
    api.post.mockReturnValue(refused(409, "Žádná žádost o přátelství tu nečeká.", "NO_REQUEST"))

    await user.click(screen.getByRole("button", { name: "Přijmout" }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Žádost už mezitím neplatí. Můžeš poslat svoji."),
    )
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(topName()).toHaveTextContent("Eva Horáková")
    expect(screen.queryByText("Posílá ti žádost")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Přidat" })).toBeInTheDocument()
  })

  it("a request withdrawn with no additions left today: the toast doesn't offer to send mine", async () => {
    const eva = partner("eva", "Eva Horáková", { hasRequestedMe: true })
    await show(page({ items: [eva, PETRA], limit: limit(0) }))
    api.post.mockReturnValue(refused(409, "Žádná žádost o přátelství tu nečeká.", "NO_REQUEST"))

    await userEvent.click(screen.getByRole("button", { name: "Přijmout" }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Žádost už mezitím neplatí."))
    expect(topName()).toHaveTextContent("Eva Horáková")
  })

  it.each([
    ["with the photo they show to everyone", "eva-photo", /\/images\/eva-photo\/small$/],
    ["with their initials without one", null, undefined],
  ])("the match: %s", async (_name, photoKey, src) => {
    await show(
      page({ items: [partner("eva", "Eva Horáková", { hasRequestedMe: true, photoKey })] }),
    )
    api.post.mockReturnValue(asJson({ state: "friends", limit: limit(20) }))

    await userEvent.click(screen.getByRole("button", { name: "Přijmout" }))

    const dialog = await screen.findByRole("dialog", { name: "Je to shoda!" })
    const picture = dialog.querySelector("img")
    if (src) {
      expect(picture?.getAttribute("src")).toMatch(src)
      expect(within(dialog).queryByText("EH")).not.toBeInTheDocument()
    } else {
      expect(picture).toBeNull()
      expect(within(dialog).getByText("EH")).toBeInTheDocument()
    }
  })

  it("a failure brings the card back with the API's message", async () => {
    const user = userEvent.setup()
    await show()
    api.post.mockReturnValue(refusal("Žádost se nepodařilo odeslat. Zkus to znovu."))

    await user.click(screen.getByRole("button", { name: "Přidat" }))

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Žádost se nepodařilo odeslat. Zkus to znovu."),
    )
    expect(topName()).toHaveTextContent("Tomáš Novák")
  })

  // QA-A225: a refusal that won't change never brings the card back to be refused again
  it.each([
    ["Teď ne", "/skip"],
    ["Přidat", "/request"],
  ])(
    "%s on an account deleted or blocked meanwhile (404): the card goes, the next one comes",
    async (button, endpoint) => {
      const user = userEvent.setup()
      await show()
      api.post.mockImplementation((path: string) =>
        path.endsWith(endpoint)
          ? refused(404, "Profil není dostupný.")
          : { json: () => Promise.resolve(undefined) },
      )

      await user.click(screen.getByRole("button", { name: button }))

      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Profil už není dostupný."))
      expect(topName()).toHaveTextContent("Petra Malá")
    },
  )

  it("Přidat on someone already asked or a friend (409): done, as if sent now", async () => {
    const user = userEvent.setup()
    await show()
    api.post.mockReturnValue(refused(409, "Žádost už jsi poslal."))

    await user.click(screen.getByRole("button", { name: "Přidat" }))

    await waitFor(() => expect(topName()).toHaveTextContent("Petra Malá"))
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("counts down today's additions from five and stops Přidat at zero, Teď ne still works", async () => {
    const user = userEvent.setup()
    await show(page({ limit: limit(1) }))
    expect(screen.getByText("Dnes ještě 1 přidání.")).toBeInTheDocument()
    api.post.mockImplementation((path: string) =>
      path.endsWith("/request")
        ? asJson({ state: "outgoing", limit: limit(0) })
        : { json: () => Promise.resolve(undefined) },
    )

    await user.click(screen.getByRole("button", { name: "Přidat" }))

    const add = screen.getByRole("button", { name: "Přidat" })
    await waitFor(() => expect(add).toHaveAttribute("aria-disabled", "true"))
    expect(add).toHaveFocus()
    await user.click(add)
    expect(api.post).toHaveBeenCalledTimes(1)
    // the reason is the button's description (#473); without the paid plan no word of plans
    expect(add).toHaveAccessibleDescription(
      "Na dnešek máš přidáno dost. Další lidi můžeš přidat zítra od 0:00.",
    )
    expect(screen.queryByText(/tarif/i)).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Zobrazit tarify" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Teď ne" })).toBeEnabled()
    expect(topName()).toHaveTextContent("Petra Malá")
    // a click sooner than 200 ms after the last one is dropped as a double click
    await new Promise((resolve) => setTimeout(resolve, 250))
    await user.click(screen.getByRole("button", { name: "Teď ne" }))
    expect(api.post).toHaveBeenLastCalledWith("partners/petra/skip")
  })

  it("at the limit Vrátit still brings the last skip back", async () => {
    const user = userEvent.setup()
    await show(page({ limit: limit(0) }))

    await user.click(screen.getByRole("button", { name: "Teď ne" }))
    await user.click(await screen.findByRole("button", { name: "Vrátit předchozí" }))

    expect(topName()).toHaveTextContent("Tomáš Novák")
    expect(screen.getByRole("button", { name: "Přidat" })).toHaveAttribute("aria-disabled", "true")
  })

  it("at zero their waiting request can still be accepted: incoming requests aren't behind the limit (#473)", async () => {
    const user = userEvent.setup()
    await show(
      page({
        items: [partner("eva", "Eva Horáková", { hasRequestedMe: true })],
        limit: limit(0),
      }),
    )
    api.post.mockReturnValue(asJson({ state: "friends", limit: limit(0) }))

    const add = screen.getByRole("button", { name: "Přijmout" })
    expect(add).toHaveAttribute("aria-disabled", "false")
    expect(add).not.toHaveAccessibleDescription()
    await user.click(add)

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("partners/eva/request", {
        searchParams: { intent: "accept" },
      }),
    )
  })

  it("loads the next page before the cards run out", async () => {
    const many = Array.from({ length: 6 }, (_, index) => partner(`p${index}`, `Člověk ${index}`))
    await show([
      page({ items: many, nextCursor: "next" }),
      page({ items: [partner("q", "Další člověk")] }),
    ])
    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Teď ne" }))

    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith("partners/suggestions", {
        searchParams: { radiusKm: 10, cursor: "next" },
      }),
    )
  })

  it("nobody left: says so, offers the wider radius and moves focus there", async () => {
    const user = userEvent.setup()
    const onWiden = vi.fn()
    await show(page({ items: [TOMAS] }), onWiden)

    await user.click(screen.getByRole("button", { name: "Teď ne" }))

    const heading = await screen.findByRole("heading", {
      name: "V okolí 10 km teď nikdo další není.",
    })
    await waitFor(() => expect(heading).toHaveFocus())
    await user.click(screen.getByRole("button", { name: "Hledat do 25 km" }))
    expect(onWiden).toHaveBeenCalledWith(25)
  })

  it("without a finished onboarding the profile comes first", async () => {
    api.get.mockReturnValue(asJson(page({ items: [], missing: ["onboarding", "locality"] })))
    await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <PartnerDeck
          viewerId="jana"
          viewerName="Jana Nová"
          radiusKm={10}
          onWiden={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(
      await screen.findByRole("heading", {
        name: "Doplň místo a zájmy, ať víme, koho ti ukázat.",
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Nastavit v profilu" })).toHaveAttribute(
      "href",
      "/profil/upravit",
    )
  })

  it("hidden from others: sees nobody either, and „Ukázat mě“ turns it back on", async () => {
    api.get.mockReturnValueOnce(asJson(page({ items: [], hidden: true })))
    api.patch.mockReturnValue(Promise.resolve(undefined))
    await renderWithRouter(
      <QueryClientProvider client={new QueryClient()}>
        <PartnerDeck
          viewerId="jana"
          viewerName="Jana Nová"
          radiusKm={10}
          onWiden={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(
      await screen.findByRole("heading", { name: "Teď tě v Najdi parťáka nikdo nevidí." }),
    ).toBeInTheDocument()
    api.get.mockReturnValue(asJson(page()))
    await userEvent.click(screen.getByRole("button", { name: "Ukázat mě" }))

    expect(api.patch).toHaveBeenCalledWith("me/profile", { json: { partnerDiscoverable: true } })
    expect(await screen.findByRole("article", { name: "Tomáš Novák" })).toBeInTheDocument()
  })

  it.each([
    ["{ArrowRight}", "Přidat", "partners/tomas/request"],
    ["{ArrowLeft}", "Teď ne", "partners/tomas/skip"],
  ])(
    "%s from the name link: the focus moves to „%s“ before the card goes",
    async (key, button, path) => {
      const user = userEvent.setup()
      await show()

      within(screen.getByRole("article")).getByRole("link", { name: "Tomáš Novák" }).focus()
      await user.keyboard(key)

      await waitFor(() => expect(api.post).toHaveBeenCalledWith(path))
      expect(screen.getByRole("button", { name: button })).toHaveFocus()
    },
  )

  it("after the last card the buttons stay, and Vrátit still brings it back", async () => {
    const user = userEvent.setup()
    await show(page({ items: [TOMAS] }))

    await user.click(screen.getByRole("button", { name: "Teď ne" }))

    await screen.findByRole("heading", { name: "V okolí 10 km teď nikdo další není." })
    expect(screen.getByRole("button", { name: "Teď ne" })).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("button", { name: "Přidat" })).toHaveAttribute("aria-disabled", "true")

    await user.click(screen.getByRole("button", { name: "Vrátit předchozí" }))

    expect(await screen.findByRole("article", { name: "Tomáš Novák" })).toBeInTheDocument()
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith("partners/tomas/skip"))
  })

  it("a failed skip brings the card back and leaves nothing to undo", async () => {
    const user = userEvent.setup()
    await show()
    api.post.mockImplementationOnce(() => Promise.reject(new Error("Přeskočení se nepovedlo.")))

    await user.click(screen.getByRole("button", { name: "Teď ne" }))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Přeskočení se nepovedlo."))
    expect(topName()).toHaveTextContent("Tomáš Novák")
    expect(screen.queryByRole("button", { name: "Vrátit předchozí" })).not.toBeInTheDocument()
    expect(api.delete).not.toHaveBeenCalled()
  })

  it("an error says so in the card's place, with a retry", async () => {
    api.get.mockReturnValue(refusal("boom"))
    await renderWithRouter(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <PartnerDeck
          viewerId="jana"
          viewerName="Jana Nová"
          radiusKm={10}
          onWiden={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Lidi z okolí se nepodařilo načíst. Zkontroluj připojení a zkus to znovu.",
    )
    api.get.mockReturnValue(asJson(page()))
    await act(async () => {
      await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    })
    expect(await screen.findByRole("article")).toBeInTheDocument()
  })
})
