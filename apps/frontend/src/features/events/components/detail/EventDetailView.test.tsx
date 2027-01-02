import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { expectValidDescriptionList } from "@/test/expectValidDescriptionList"
import { renderWithRouter } from "@/test/renderWithRouter"

import { anEventDetail } from "@/features/events/test/anEvent"

import { EventDetailView } from "./EventDetailView"

// the fixture starts Fri 23. 10. 2026 17:30 Prague time
const beforeStart = new Date("2026-10-23T08:00:00.000Z")
const afterEnd = new Date("2026-11-20T08:00:00.000Z")

const stubDesktop = (isDesktop: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: isDesktop,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))

/** The avatars under „Kdo jde“ / „Kdo byl“, not the breadcrumbs' list. */
const participantsList = () =>
  within(screen.getByRole("heading", { name: /^Kdo (jde|byl)/ }).closest("section")!).getByRole(
    "list",
  )

describe("EventDetailView", () => {
  // the fixture's event is on 23. 10. 2026: render it before it starts, unless a test says
  // otherwise with `now`; a past event shows how it ended instead of the capacity (#61).
  // Only Date is faked, the timers stay real for the async rendering.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(beforeStart)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("shows what, when, where, who organizes it and how many are coming", async () => {
    await renderWithRouter(
      <EventDetailView event={anEventDetail({ approvedCount: 3, missingToMin: 1 })} />,
    )

    expect(
      screen.getByRole("heading", { level: 1, name: "Language exchange: CZ/EN/ES" }),
    ).toBeInTheDocument()
    // Figma: Activity tile with the activity and its category
    expect(screen.getByText("Jazykový tandem")).toBeInTheDocument()
    expect(screen.getByText(/Procvičte si angličtinu/)).toBeInTheDocument()
    expect(screen.getByText("Pá 23. 10. 2026 · 17:30")).toBeInTheDocument()
    expect(screen.getByText("Kavárna Pražírna, Dělnická 12, Praha 8")).toBeInTheDocument()
    expect(screen.getByLabelText("Místo akce na mapě")).toBeInTheDocument()
    // #373: the place in a map app, for directions — not only OSM's licence link
    expect(screen.getByRole("link", { name: /^Mapy\.com/ })).toHaveAttribute(
      "href",
      expect.stringContaining("mapy.com/fnc/v1/showmap"),
    )
    // a new tab, said as LegalLink says it (jsdom drops the space before the hidden text)
    expect(
      screen.getByRole("link", { name: /^Google Maps ?\(otevře se v novém panelu\)$/ }),
    ).toHaveAttribute("target", "_blank")
    expect(screen.getByText("Bez schválení – kdo se přihlásí, je na akci")).toBeInTheDocument()
    // the organizer's name opens their public profile (#179)
    expect(screen.getByRole("link", { name: "Petra" })).toHaveAttribute("href", "/uzivatele/u1")
    // „Pořádá“ names the role; no „Organizátor“ under a woman's name, no
    // „ověřený e-mail“ every organizer has
    expect(screen.queryByText(/Organizátor|ověřený e-mail/)).not.toBeInTheDocument()
    // without approval there is nothing for them to decide
    expect(screen.queryByText("Schvaluje žádosti o účast")).not.toBeInTheDocument()
    expect(screen.getByText("Chybí ještě 1")).toBeInTheDocument()
    expect(screen.getByText("3 z 12")).toBeInTheDocument()
    expect(screen.getByText("min. 4")).toBeInTheDocument()
    // „Kdo jde“ as the viewer's „Jdu“, not „Přihlášení“ next to „Přihlásit se“
    expect(screen.getByRole("heading", { name: "Kdo jde · 3 z 12" })).toBeInTheDocument()
    // the facts are a valid <dl> (Kdy, Kde, Přihlašování)
    expectValidDescriptionList(screen.getByText("Kdy").closest("dl")!)
  })

  describe("people off the app (#556)", () => {
    // 4 names on the list, the organizer counts 5 more of 12; the API's capacity counts them
    const withOffApp = (overrides = {}) =>
      anEventDetail({ offAppCount: 5, missingToMin: 0, freeSpots: 3, ...overrides })

    it("the count includes them, and the bar and the list say why it is more than the names", async () => {
      await renderWithRouter(<EventDetailView event={withOffApp()} />)

      expect(screen.getByText("9 z 12, z toho 5 mimo aplikaci")).toBeInTheDocument()
      expect(screen.getByText("3 volná místa")).toBeInTheDocument()
      expect(screen.getByRole("heading", { name: "Kdo jde · 9 z 12" })).toBeInTheDocument()
      // the names stay the people in the app; the rest have none
      expect(within(participantsList()).getAllByRole("listitem")).toHaveLength(4)
      expect(screen.getByText("+5 mimo aplikaci")).toBeInTheDocument()
    })

    it("without the names the count still says them apart", async () => {
      await renderWithRouter(<EventDetailView event={withOffApp({ participants: null })} />)

      expect(screen.getByRole("heading", { name: "Kdo jde · 9 z 12" })).toBeInTheDocument()
      expect(screen.getByText("9 z 12, z toho 5 mimo aplikaci")).toBeInTheDocument()
    })

    it("only the organizer's people so far: nobody from the app to name", async () => {
      await renderWithRouter(
        <EventDetailView
          event={withOffApp({
            approvedCount: 0,
            offAppCount: 2,
            missingToMin: 2,
            freeSpots: 10,
            participants: [],
          })}
        />,
      )

      expect(screen.getByRole("heading", { name: "Kdo jde · 2 z 12" })).toBeInTheDocument()
      expect(
        screen.getByText("Z aplikace zatím nikdo nejde, mimo aplikaci jdou 2 lidi."),
      ).toBeInTheDocument()
      expect(screen.queryByText("Zatím se nikdo nepřihlásil.")).not.toBeInTheDocument()
    })

    it("a past event says everyone who came", async () => {
      vi.setSystemTime(afterEnd)
      await renderWithRouter(<EventDetailView event={withOffApp({ approvedCount: 1 })} />)

      expect(screen.getByText("Sešlo se 6 lidí")).toBeInTheDocument()
    })
  })

  it.each([true, false])(
    "puts what the page gives as „similar“ under „Pořádá“, before „Nahlásit“ (#351, Figma A-05v/A-05vd, desktop %s)",
    async (isDesktop) => {
      stubDesktop(isDesktop)
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail()}
          similar={<section aria-label="Podobné akce">Podobné</section>}
          report={<button type="button">Nahlásit akci</button>}
        />,
      )

      const similar = screen.getByRole("region", { name: "Podobné akce" })
      const organizer = screen.getByRole("heading", { name: "Pořádá" })
      const report = screen.getByRole("button", { name: "Nahlásit akci" })
      const follows = (a: Node, b: Node) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
      expect(follows(organizer, similar)).toBe(true)
      expect(follows(similar, report)).toBe(true)
      // on desktop in the main column, not under the panel
      expect(similar.closest("article")).not.toBeNull()
    },
  )

  it("the organizer's own image is the detail's photo (#77)", async () => {
    const { container } = await renderWithRouter(
      <EventDetailView event={anEventDetail({ imageKey: "k-plakat" })} />,
    )

    const images = container.querySelectorAll("[data-slot=activity-photo] img")
    expect(images.length).toBeGreaterThan(0)
    for (const img of images) {
      expect(img.getAttribute("src")).toMatch(/\/images\/k-plakat$/)
    }
  })

  it.each([
    [{ approvedCount: 4, missingToMin: 0, freeSpots: 8 }, "8 volných míst"],
    [{ approvedCount: 11, missingToMin: 0, freeSpots: 1 }, "1 volné místo"],
    [{ approvedCount: 12, missingToMin: 0, freeSpots: 0, isFull: true }, "Plno"],
  ])("shows the occupancy %o as „%s“", async (capacity, label) => {
    await renderWithRouter(<EventDetailView event={anEventDetail(capacity)} />)

    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it("lists the participants when the API sends their names (someone taking part, #174)", async () => {
    await renderWithRouter(<EventDetailView event={anEventDetail()} />)

    expect(screen.getByRole("heading", { name: "Kdo jde · 4 z 12" })).toBeInTheDocument()
    const list = participantsList()
    expect(within(list).getAllByRole("listitem")).toHaveLength(4)
    // each avatar opens that person's public profile (#179)
    expect(within(list).getByRole("link", { name: "Jana S. (Jana Svobodová)" })).toHaveAttribute(
      "href",
      "/uzivatele/u2",
    )
  })

  it.each([
    [{ approvedCount: 4, missingToMin: 0, freeSpots: 8 }, "8 volných míst"],
    [{ approvedCount: 2, missingToMin: 2, freeSpots: 10 }, "Chybí ještě 2"],
    [{ approvedCount: 12, missingToMin: 0, freeSpots: 0, isFull: true }, "Plno"],
  ])(
    "without the names (#174) shows the occupancy %o as „%s“ and only the count in „Kdo jde“",
    async (capacity, label) => {
      await renderWithRouter(
        <EventDetailView event={anEventDetail({ ...capacity, participants: null })} />,
      )

      expect(screen.getByText(label)).toBeInTheDocument()
      expect(screen.getByRole("heading", { name: /^Kdo jde · \d+ z 12$/ })).toBeInTheDocument()
      expect(screen.queryByText(/Jana Svobodová/)).not.toBeInTheDocument()
      // Figma A-05d: when the names show — signing in alone doesn't do it; a full event
      // takes no one more, so no promise there (#528)
      expect(
        screen.getByText(
          "isFull" in capacity
            ? "Jména vidí ti, kdo jdou."
            : "Jména uvidíš, až se na akci přihlásíš.",
        ),
      ).toBeInTheDocument()
    },
  )

  it("with a request waiting, the names show once the organizer approves it (Figma A-05)", async () => {
    await renderWithRouter(
      <EventDetailView event={anEventDetail({ participants: null, myParticipation: "pending" })} />,
    )

    expect(screen.getByText("Jména uvidíš, až tě organizátor schválí.")).toBeInTheDocument()
  })

  it("the band's line says when, where and how full (Figma A-05d)", async () => {
    stubDesktop(true)
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ approvedCount: 3, missingToMin: 1 })}
        now={beforeStart}
      />,
    )

    expect(screen.getByText(/^Pá 23\. 10\. · 17:30 · .+ · do minima chybí 1$/)).toBeInTheDocument()
  })

  it("puts the viewer first as „Ty“ and names everyone under the avatars (Figma A-05c)", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail()}
        viewerId="u4"
      />,
    )

    const names = within(participantsList())
      .getAllByRole("listitem")
      .map((item) => item.textContent)
    expect(names).toEqual(["LČTy", "JSJana S. (Jana Svobodová)", "TDTomáš D.", "MNMarek N."])
    expect(screen.getByText("Ty, Jana S. (Jana Svobodová), Tomáš D., Marek N.")).toBeInTheDocument()
  })

  it("a cancelled event without the names promises none", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ status: "cancelled", cancelReason: "Prší.", participants: null })}
      />,
    )

    expect(screen.queryByRole("heading", { name: /Kdo jde/ })).not.toBeInTheDocument()
  })

  it("a deactivated event tells the superadmin why, and that it is out of every list (#308)", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ status: "hidden", hiddenReason: "Placené doučování." })}
      />,
    )

    const notice = document.querySelector<HTMLElement>("[data-slot=alert]")!
    expect(notice).toHaveTextContent("Akce je deaktivovaná")
    expect(notice).toHaveTextContent("Důvod: Placené doučování.")
    expect(notice).toHaveTextContent(
      "Vidíš ji jen ty jako správce HobbyHubu, ostatním se na odkazu ukáže, že akce není dostupná.",
    )
    // a state, not an error (review #380)
    expect(notice).not.toHaveClass("border-destructive")
  })

  it("without a reason the notice says no „Důvod“", async () => {
    await renderWithRouter(<EventDetailView event={anEventDetail({ status: "hidden" })} />)

    expect(document.querySelector<HTMLElement>("[data-slot=alert]")!).not.toHaveTextContent("Důvod")
  })

  it("an event of a deactivated group says it comes back with the group (review #706)", async () => {
    await renderWithRouter(
      <EventDetailView event={anEventDetail({ status: "hidden", hiddenWithGroup: true })} />,
    )

    // a state, not an error: read in its place, no role=alert (QA-A174)
    expect(
      screen.getByText(
        "Deaktivovaná je i její skupina, takže akci teď obnovit nejde. Skupinu obnovíš v historii zásahů.",
        { exact: false },
      ),
    ).toBeInTheDocument()
  })

  it("a published event has no such notice", async () => {
    await renderWithRouter(<EventDetailView event={anEventDetail()} />)

    expect(screen.queryByText("Akce je deaktivovaná")).not.toBeInTheDocument()
  })

  // #370: nobody can join a past event any more, so the names aren't promised
  it("over and without the names: says who sees them instead of promising them", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ participants: null })}
        now={afterEnd}
      />,
    )

    expect(screen.getByText("Jména vidí ti, kdo byli na akci.")).toBeInTheDocument()
    expect(screen.queryByText(/Jména uvidíš/)).not.toBeInTheDocument()
  })

  // QA-13: „Kdo jde · 4 z 8“ under „Proběhlo“ spoke of the past in the future
  it("over: „Kdo byl“ with the count, without the maximum", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ approvedCount: 4, missingToMin: 0, participants: null })}
        now={afterEnd}
      />,
    )

    expect(screen.getByRole("heading", { name: "Kdo byl · 4" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: /Kdo jde/ })).not.toBeInTheDocument()
  })

  // QA-A036: below its minimum it didn't take place, so nobody „was“ there
  it("over below its minimum: „Přihlášení“, not „Kdo byl“", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ approvedCount: 2, missingToMin: 2, participants: null })}
        now={afterEnd}
      />,
    )

    expect(screen.getByRole("heading", { name: "Přihlášení · 2" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: /Kdo byl/ })).not.toBeInTheDocument()
    expect(screen.getByText("Jména vidí ti, kdo se přihlásili.")).toBeInTheDocument()
  })

  it("over with nobody signed up: no „zatím“ (#370)", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ approvedCount: 0, missingToMin: 4, participants: null })}
        now={afterEnd}
      />,
    )

    expect(screen.getByText("Nikdo se nepřihlásil.")).toBeInTheDocument()
  })

  it("nobody joined yet: says so to a visitor too, instead of promising names (review #269)", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ approvedCount: 0, missingToMin: 4, participants: null })}
      />,
    )

    expect(screen.getByText("Zatím se nikdo nepřihlásil.")).toBeInTheDocument()
    expect(screen.queryByText(/Jména uvidíš/)).not.toBeInTheDocument()
  })

  it("says when nobody has joined yet", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ approvedCount: 0, missingToMin: 4, participants: [] })}
      />,
    )

    expect(screen.getByText("Zatím se nikdo nepřihlásil.")).toBeInTheDocument()
  })

  it("a group's event is organized by the group, linked to its page, and says who sees it (#70, A-05g)", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({
          group: { id: "g1", name: "Tandem Praha" },
          visibility: "members",
        })}
      />,
    )

    // under „Pořádá“, and in the breadcrumbs above the title (N27)
    for (const link of screen.getAllByRole("link", { name: "Tandem Praha" })) {
      expect(link).toHaveAttribute("href", "/skupiny/g1")
    }
    expect(screen.queryByText("Petra")).not.toBeInTheDocument()
    expect(screen.getByText("Kdo akci vidí")).toBeInTheDocument()
    expect(screen.getByText("Jen pro členy skupiny")).toBeInTheDocument()
  })

  it("eight going: a phone shows six avatars and „+2“, three names and how many more (N40)", async () => {
    const participants = ["Ada", "Bob", "Cyril", "Dana", "Eva", "Filip", "Gita", "Hana"].map(
      (nickname, index) => ({ id: `p${index}`, nickname, fullName: null }),
    )
    await renderWithRouter(
      <EventDetailView event={anEventDetail({ approvedCount: 8, participants })} />,
    )

    const items = within(participantsList()).getAllByRole("listitem")
    expect(items).toHaveLength(9)
    expect(items[6]).toHaveClass("max-md:hidden")
    expect(items[5]).not.toHaveClass("max-md:hidden")
    expect(items[8]).toHaveClass("md:hidden")
    expect(items[8]).toHaveTextContent("+2")
    expect(screen.getByText(/^Ada, Bob, Cyril a 5 dalších$/)).toHaveClass("md:hidden")
  })

  it("breadcrumbs: a group's event under Skupiny › its group, any other under Akce (N27)", async () => {
    const { unmount } = await renderWithRouter(
      <EventDetailView event={anEventDetail({ group: { id: "g1", name: "Tandem Praha" } })} />,
    )
    const crumbs = screen.getByRole("navigation", { name: "Drobečková navigace" })
    expect(
      within(crumbs)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Skupiny", "Tandem Praha"])
    unmount()

    await renderWithRouter(<EventDetailView event={anEventDetail()} />)
    const plain = screen.getByRole("navigation", { name: "Drobečková navigace" })
    expect(within(plain).getByRole("link", { name: "Akce" })).toHaveAttribute("href", "/akce")
  })

  it("a group's event shows the group's card the page passes in, once loaded", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ group: { id: "g1", name: "Tandem Praha" } })}
        organizerGroup={<p>Karta skupiny</p>}
      />,
    )

    expect(screen.getByText("Karta skupiny")).toBeInTheDocument()
    expect(screen.getByText("Veřejná")).toBeInTheDocument()
  })

  it("a person's event doesn't say who sees it", async () => {
    await renderWithRouter(<EventDetailView event={anEventDetail()} />)

    expect(screen.queryByText("Kdo akci vidí")).not.toBeInTheDocument()
  })

  it("names the approval when the organizer approves, and leaves out an empty description", async () => {
    await renderWithRouter(
      <EventDetailView event={anEventDetail({ approvalMode: "approval", description: null })} />,
    )

    expect(screen.getByText("Se schválením organizátora")).toBeInTheDocument()
    // and who decides, under the organizer's name
    expect(screen.getByText("Schvaluje žádosti o účast")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "O akci" })).not.toBeInTheDocument()
  })

  it("a cancelled event keeps its detail with the reason, not the capacity", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail({ status: "cancelled", cancelReason: "Herna má zavřeno." })}
      />,
    )

    expect(screen.getByText(/ · akce je zrušená$/)).toBeInTheDocument()
    expect(screen.getByText("Akce je zrušená")).toBeInTheDocument()
    // who was coming still matters to those who had the names (#43); review #269
    expect(screen.getByRole("heading", { name: /Kdo jde/ })).toBeInTheDocument()
    expect(screen.getByText("Herna má zavřeno.")).toBeInTheDocument()
    expect(screen.queryByText("4 z 12")).not.toBeInTheDocument()
    expect(screen.queryByText("min. 4")).not.toBeInTheDocument()
    // it no longer happens, whatever its numbers say
    expect(screen.queryByText("Koná se")).not.toBeInTheDocument()
  })

  // DESIGN.md › Koná se stamp: only once the minimum is reached, full included
  it.each([
    [{ approvedCount: 3, missingToMin: 1 }, false],
    [{ approvedCount: 4, missingToMin: 0 }, true],
    [{ approvedCount: 12, missingToMin: 0, freeSpots: 0, isFull: true }, true],
  ])("with %o the „Koná se“ stamp shows: %s", async (numbers, isShown) => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail(numbers)}
        now={beforeStart}
      />,
    )

    expect(Boolean(screen.queryByText("Koná se"))).toBe(isShown)
  })

  it("an event that is over has no „Koná se“ stamp, its minimum reached or not (Figma A-05h)", async () => {
    const event = anEventDetail({ approvedCount: 4, missingToMin: 0 })
    await renderWithRouter(
      <EventDetailView
        event={event}
        // without an end time it is over once its day ends (review #269)
        now={new Date("2026-10-24T08:00:00.000Z")}
      />,
    )

    expect(screen.queryByText("Koná se")).not.toBeInTheDocument()
  })

  it.each([
    [{ approvedCount: 5, missingToMin: 0 }, "Proběhlo", "Sešlo se 5 lidí"],
    [{ approvedCount: 2, missingToMin: 2 }, "Nekonalo se", "Do minima chyběli 2 lidé"],
  ])(
    "an event that is over says how it ended instead of the capacity (Figma A-05h, #61)",
    async (occupancy, badge, outcome) => {
      const { container } = await renderWithRouter(
        <EventDetailView
          event={anEventDetail(occupancy)}
          now={new Date("2026-10-24T08:00:00.000Z")}
        />,
      )

      expect(screen.getAllByText(badge).length).toBeGreaterThan(0)
      expect(screen.getAllByText(outcome).length).toBeGreaterThan(0)
      expect(container.querySelector("[data-slot=capacity-track]")).toBeNull()
    },
  )

  describe("on the way there (PO-05)", () => {
    it("offers the calendar for an event ahead", async () => {
      await renderWithRouter(<EventDetailView event={anEventDetail()} />)

      expect(screen.getByRole("button", { name: "Přidat do kalendáře" })).toHaveAttribute(
        "data-variant",
        "outline",
      )
    })

    it("who goes gets the calendar as the main button", async () => {
      await renderWithRouter(
        <EventDetailView event={anEventDetail({ myParticipation: "approved" })} />,
      )

      expect(screen.getByRole("button", { name: "Přidat do kalendáře" })).toHaveAttribute(
        "data-variant",
        "default",
      )
    })

    it.each([
      ["cancelled", { status: "cancelled" as const }, beforeStart],
      ["over", {}, afterEnd],
    ])("a %s event offers no calendar", async (_, overrides, now) => {
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail(overrides)}
          now={now}
        />,
      )

      expect(screen.queryByRole("button", { name: "Přidat do kalendáře" })).not.toBeInTheDocument()
    })
  })

  it("shows the organizer's actions the page passes in", async () => {
    await renderWithRouter(
      <EventDetailView
        event={anEventDetail()}
        organizerActions={<button type="button">Zrušit akci</button>}
      />,
    )

    expect(screen.getByRole("button", { name: "Zrušit akci" })).toBeInTheDocument()
  })

  describe("layout (Figma A-05, A-05d)", () => {
    afterEach(() => vi.unstubAllGlobals())

    // `a` comes before `b` in the document, i.e. in the reading order
    const inOrder = (...nodes: Node[]) =>
      nodes
        .slice(1)
        .every((node, i) =>
          Boolean(nodes[i]!.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING),
        )

    const renderDetail = async ({ isDesktop }: { isDesktop: boolean }) => {
      stubDesktop(isDesktop)
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail({ approvedCount: 3, missingToMin: 1 })}
          participation={<button type="button">Přijdu</button>}
          organizerActions={<button type="button">Upravit</button>}
        />,
      )
      return screen.getByRole("region", { name: "Termín, místo a účast" })
    }

    it("desktop: the panel holds the capacity, the facts, the map and the actions, in this order", async () => {
      const panel = await renderDetail({ isDesktop: true })

      expect(
        inOrder(
          within(panel).getByText("Chybí ještě 1"),
          within(panel).getByText("Kdy"),
          within(panel).getByLabelText("Místo akce na mapě"),
          within(panel).getByRole("button", { name: "Přijdu" }),
          within(panel).getByRole("button", { name: "Sdílet odkaz" }),
          within(panel).getByRole("button", { name: "Upravit" }),
        ),
      ).toBe(true)
      // on the left: O akci → Kdo jde → Pořádá
      const left = ["O akci", "Kdo jde · 3 z 12", "Pořádá"].map((name) =>
        screen.getByRole("heading", { name }),
      )
      left.forEach((heading) => expect(panel).not.toContainElement(heading))
      expect(inOrder(...left)).toBe(true)
    })

    it.each([
      ["requests wait: right under the capacity", true],
      ["nothing waits: after what the event is about", false],
    ])("phone: the organizer's part when %s", async (_, isManagementFirst) => {
      stubDesktop(false)
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail({ approvedCount: 3, missingToMin: 1, description: "Hrajeme." })}
          management={<h2>Správa akce</h2>}
          isManagementFirst={isManagementFirst}
          promotionOffer={<button type="button">Promovat akci</button>}
        />,
      )

      const management = screen.getByRole("heading", { name: "Správa akce" })
      const about = screen.getByRole("heading", { name: "O akci" })
      expect(inOrder(screen.getByText("Chybí ještě 1"), management)).toBe(true)
      const offer = screen.getByRole("button", { name: "Promovat akci" })
      expect(inOrder(management, offer)).toBe(isManagementFirst)
      expect(inOrder(offer, screen.getByText("Kdy"))).toBe(true)
      expect(inOrder(management, screen.getByText("Kdy"))).toBe(isManagementFirst)
      expect(inOrder(about, management)).toBe(!isManagementFirst)
    })

    it("phone: „Upravit akci“ stands in the activity's row, before the title", async () => {
      stubDesktop(false)
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail()}
          editAction={<a href="/akce/e1/upravit">Upravit akci</a>}
        />,
      )

      expect(
        inOrder(
          screen.getByRole("link", { name: "Upravit akci" }),
          screen.getByRole("heading", { level: 1 }),
        ),
      ).toBe(true)
    })

    it("phone: sharing at the top, the capacity right under the title, the action in the bar at the end", async () => {
      const panel = await renderDetail({ isDesktop: false })

      expect(
        inOrder(
          screen.getByRole("button", { name: "Sdílet" }),
          screen.getByRole("heading", { level: 1 }),
          within(panel).getByText("Chybí ještě 1"),
          within(panel).getByText("Kdy"),
          within(panel).getByLabelText("Místo akce na mapě"),
          screen.getByRole("heading", { name: "O akci" }),
          screen.getByRole("heading", { name: "Kdo jde · 3 z 12" }),
          screen.getByRole("heading", { name: "Pořádá" }),
          screen.getByRole("button", { name: "Přijdu" }),
        ),
      ).toBe(true)
      // the bar above the bottom navigation stays in sight while scrolling
      expect(screen.getByRole("button", { name: "Přijdu" }).parentElement).toHaveClass(
        "sticky",
        "bottom-16",
      )
      // sharing is in the bar at the top on a phone (Header/Sub), not in the panel
      expect(within(panel).queryByRole("button", { name: /Sdílet/ })).not.toBeInTheDocument()
    })

    // PO-06 (#533): a participant of an event short of its minimum fills it by sharing
    describe("a participant of an event short of its minimum", () => {
      const renderShort = async (isDesktop: boolean, event = {}) => {
        stubDesktop(isDesktop)
        await renderWithRouter(
          <EventDetailView
            event={anEventDetail({
              approvedCount: 2,
              missingToMin: 2,
              myParticipation: "approved",
              ...event,
            })}
            participation={<button type="button">Odhlásit se</button>}
          />,
        )
      }

      it("desktop: the panel's „Sdílet odkaz“ is the main button", async () => {
        await renderShort(true)

        expect(screen.getByRole("button", { name: "Sdílet odkaz" })).toHaveAttribute(
          "data-variant",
          "default",
        )
      })

      it("phone: sharing moves from the top bar into the action bar, once", async () => {
        await renderShort(false)

        const share = screen.getByRole("button", { name: "Sdílet odkaz" })
        expect(share).toHaveAttribute("data-variant", "default")
        expect(share.parentElement).toHaveClass("sticky", "bottom-16")
        expect(screen.queryByRole("button", { name: "Sdílet" })).not.toBeInTheDocument()
      })

      // review #538: the main button before the ghost „Odhlásit se“, on one row under the state
      it("phone: „Sdílet odkaz“ and „Odhlásit se“ share one row, the main one first", async () => {
        await renderShort(false)

        const bar = screen.getByRole("button", { name: "Sdílet odkaz" }).parentElement
        expect(bar).toHaveClass(
          "flex",
          "flex-wrap",
          "[&_[data-participation=leave]]:order-last",
          "[&_[data-participation=state]]:basis-full",
        )
        expect(screen.getByRole("button", { name: "Sdílet odkaz" })).toHaveClass("flex-1")
      })

      // the organizer signed up for their own event: their action is the one „Sdílet odkaz“
      it.each([
        ["desktop", true],
        ["phone", false],
      ])("%s: who manages it gets no second main „Sdílet odkaz“", async (_, isDesktop) => {
        stubDesktop(isDesktop)
        await renderWithRouter(
          <EventDetailView
            event={anEventDetail({
              approvedCount: 2,
              missingToMin: 2,
              myParticipation: "approved",
              canManage: true,
            })}
            participation={
              <button
                type="button"
                data-variant="default"
              >
                Sdílet odkaz
              </button>
            }
            isShareInAction
          />,
        )

        const shares = screen.getAllByRole("button", { name: /^Sdílet/ })
        expect(shares).toHaveLength(1)
        expect(shares[0]).toBe(screen.getByRole("button", { name: "Sdílet odkaz" }))
      })

      it("once the minimum is reached, sharing is back as it was", async () => {
        await renderShort(false, { approvedCount: 4, missingToMin: 0 })

        expect(screen.getByRole("button", { name: "Sdílet" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Sdílet odkaz" })).not.toBeInTheDocument()
      })
    })
  })

  it("shows a skeleton while loading", async () => {
    await renderWithRouter(<EventDetailView isLoading />)

    expect(screen.getByLabelText("Načítám akci")).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1, name: "Detail akce" })).toBeInTheDocument()
  })

  // PO 26. 11. (the top bar „hiding“): the phone's bar is there from the start, so the header
  // doesn't show while loading and then jump away once the event is here
  it.each([
    [false, true],
    [true, false],
  ])("while loading, desktop %s: the phone's bar %s", async (isDesktop, hasBar) => {
    stubDesktop(isDesktop)
    const { container } = await renderWithRouter(<EventDetailView isLoading />)

    expect(Boolean(container.querySelector("[data-slot=sub-bar]"))).toBe(hasBar)
    vi.unstubAllGlobals()
  })

  // review #448: when it fails or isn't there, a phone keeps the bar too, not the header
  it.each([
    ["an error", { error: new Error("500") }],
    ["„not found“", { isNotFound: true }],
  ])("on a phone %s keeps the bar, one way back", async (_state, props) => {
    stubDesktop(false)
    const { container } = await renderWithRouter(<EventDetailView {...props} />)

    expect(container.querySelector("[data-slot=sub-bar]")).toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: /Akce|Zpět/ })).toHaveLength(1)
    vi.unstubAllGlobals()
  })

  it("renders „not available“ with a way to the list (the 404 detection is in useEventDetail)", async () => {
    await renderWithRouter(<EventDetailView isNotFound />)

    // one page for an unknown and a deactivated event (#308)
    expect(
      screen.getByRole("heading", { level: 1, name: "Akce není dostupná" }),
    ).toBeInTheDocument()
    expect(
      screen.getByText("Odkaz je neplatný, nebo akce už není k dispozici."),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Prohlédnout akce" })).toHaveAttribute("href", "/akce")
  })

  it("shows an error with a working retry button", async () => {
    const onRetry = vi.fn()
    await renderWithRouter(
      <EventDetailView
        error={new Error("Server neodpovídá")}
        onRetry={onRetry}
      />,
    )

    expect(screen.getByText("Akci se nepodařilo načíst")).toBeInTheDocument()
    expect(screen.queryByText("Server neodpovídá")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Zkusit znovu" }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  describe("„Promovat akci“ for an event short of people", () => {
    const renderOffer = async (isDesktop: boolean) => {
      stubDesktop(isDesktop)
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail({
            canManage: true,
            myParticipation: "approved",
            startsAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          })}
          promotionOffer={<button type="button">Promovat akci</button>}
          organizerActions={<button type="button">Zopakovat akci</button>}
        />,
      )
      return screen.getByRole("button", { name: "Promovat akci" })
    }

    it("phone: right under the occupancy, before the facts", async () => {
      const offer = await renderOffer(false)

      expect(offer.compareDocumentPosition(screen.getByText("Kdy"))).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
    })

    it("desktop: under the occupancy, before the facts and the repeat button", async () => {
      const offer = await renderOffer(true)

      const repeat = screen.getByRole("button", { name: "Zopakovat akci" })
      expect(offer.compareDocumentPosition(screen.getByText("Kdy"))).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      expect(offer.compareDocumentPosition(repeat)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it("defers to waiting requests even when the organizer attends", async () => {
      stubDesktop(true)
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail({
            canManage: true,
            myParticipation: "approved",
            startsAt: new Date(Date.now() + 86_400_000),
          })}
          hasRequestsToDecide
        />,
      )
      expect(screen.getByRole("button", { name: "Přidat do kalendáře" })).toHaveAttribute(
        "data-variant",
        "outline",
      )
    })

    it("the calendar isn't a second prominent button", async () => {
      await renderOffer(true)

      expect(screen.getByRole("button", { name: "Přidat do kalendáře" })).toHaveAttribute(
        "data-variant",
        "outline",
      )
    })
  })

  describe("the organizer's „Správa akce“ (#557)", () => {
    const management = (
      <section aria-label="Správa akce">
        <h2>Správa akce</h2>
      </section>
    )

    it("takes the place of „Kdo jde“ for who manages the event", async () => {
      stubDesktop(true)
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail({ canManage: true })}
          management={management}
        />,
      )

      expect(screen.getByRole("heading", { name: "Správa akce" })).toBeInTheDocument()
      expect(screen.queryByRole("heading", { name: /^Kdo jde/ })).toBeNull()
      // outside the panel: the page's own section, not a card in a card (DESIGN.md)
      const panel = screen.getByRole("region", { name: "Termín, místo a účast" })
      expect(panel).not.toContainElement(screen.getByRole("heading", { name: "Správa akce" }))
    })

    it("anyone else gets the detail as before: „Kdo jde“, no management", async () => {
      stubDesktop(true)
      await renderWithRouter(<EventDetailView event={anEventDetail()} />)

      expect(screen.getByRole("heading", { name: /^Kdo jde/ })).toBeInTheDocument()
      expect(screen.queryByRole("heading", { name: "Správa akce" })).toBeNull()
    })

    it("desktop: sharing as the organizer's action leaves no second „Sdílet odkaz“", async () => {
      stubDesktop(true)
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail({ canManage: true })}
          management={management}
          participation={<button type="button">Sdílet odkaz</button>}
          isShareInAction
        />,
      )

      expect(screen.getAllByRole("button", { name: "Sdílet odkaz" })).toHaveLength(1)
    })

    it("desktop: the bookmark sits beside the calendar then, not alone on a row", async () => {
      stubDesktop(true)
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail({ canManage: true, startsAt: new Date("2099-01-01T18:00:00Z") })}
          management={management}
          save={{ isSaved: false, isPending: false, onSavedChange: vi.fn() }}
          isShareInAction
        />,
      )

      const row = screen.getByRole("button", { name: "Uložit akci" }).parentElement!
      expect(within(row).getByRole("button", { name: /Přidat do kalendáře/ })).toBeInTheDocument()
    })

    it("phone: nor „Sdílet“ in the bar at the top", async () => {
      stubDesktop(false)
      await renderWithRouter(
        <EventDetailView
          event={anEventDetail({ canManage: true })}
          management={management}
          isShareInAction
        />,
      )

      expect(screen.queryByRole("button", { name: "Sdílet" })).toBeNull()
    })
  })
})
