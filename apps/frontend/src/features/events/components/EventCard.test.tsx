import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { EventCard } from "@/features/events/components/EventCard"
import { anEvent } from "@/features/events/test/anEvent"

const florbal = { id: "a-florbal", slug: "florbal", name: "Florbal" }
// a catalog activity newer than its photo in the library
const newActivity = { id: "a-nova", slug: "nova-aktivita", name: "Nová aktivita" }
const withActivity = (activity: typeof florbal) => {
  const event = anEvent()
  return { ...event, activity: { ...activity, category: event.activity.category } }
}

describe("EventCard", () => {
  it("a running event without a status of its own says „Probíhá“, no occupancy or bar (QA-A297)", async () => {
    const hourAgo = new Date(Date.now() - 3_600_000)
    const { container } = await renderWithRouter(
      <EventCard
        event={{
          ...anEvent(),
          startsAt: hourAgo,
          endsAt: new Date(hourAgo.getTime() + 2 * 3_600_000),
        }}
      />,
    )

    expect(screen.getByText("Probíhá")).toBeInTheDocument()
    expect(screen.queryByText(/Chybí|volná|volné|volných/)).toBeNull()
    expect(container.querySelector("[data-slot=capacity-track]")).toBeNull()
  })

  // Figma Karta akce/Foto řádek
  it("row: the activity photo with the small date tile, the line and the compact bar", async () => {
    const { container } = await renderWithRouter(<EventCard event={withActivity(florbal)} />)

    const photo = container.querySelector<HTMLElement>("[data-slot=event-photo]")!
    expect(photo).toHaveAttribute("aria-hidden", "true")
    expect(photo.querySelector("img")?.getAttribute("src")).toMatch(/florbal-480\.webp/)
    // one colour grade for the whole library (Figma: saturation −14 %, contrast +10 %)
    expect(photo.querySelector("img")).toHaveClass("saturate-86", "contrast-110")
    expect(within(photo).getByText("23")).toHaveClass("type-date-s")
    const line = screen.getByText(
      (_, el) => el?.tagName === "SPAN" && el.textContent === "17:30 · Kavárna Pražírna · Praha 8",
    )
    // the time once for a screen reader: in the <time>, hidden in the line (QA-16)
    expect(screen.getByText("Pá 23. 10. · 17:30")).toHaveClass("sr-only")
    expect(within(line).getByText("17:30")).toHaveAttribute("aria-hidden", "true")
    // drawn only as the bar, but a screen reader gets the numbers (review #259)
    expect(screen.getByText("4 z 12 · min. 4")).toHaveClass("sr-only")
    expect(container.querySelector("[data-slot=capacity-track]")).toHaveClass("h-1.5")
  })

  it.each(["row", "responsive"] as const)(
    "%s leaves room for a long badge and moves the bar to the next line when needed",
    async (variant) => {
      const longTitle = "DruhéSetkáníDobrovolníkůZKampusuProÚklidOkolí"
      const { container } = await renderWithRouter(
        <EventCard
          event={{ ...withActivity(florbal), title: longTitle }}
          variant={variant}
          status={{ kind: "pending" }}
        />,
      )

      expect(screen.getByRole("heading", { name: longTitle })).toHaveClass("wrap-anywhere")
      const badge = screen.getByText("Čeká na schválení")
      expect(badge).toHaveClass("max-w-full", "whitespace-normal")
      const track = container.querySelector("[data-slot=capacity-track]")
      expect(track?.parentElement).toHaveClass("min-w-[min(4rem,100%)]")
      expect(track?.parentElement?.parentElement).toBe(badge.parentElement)
      expect(badge.parentElement).toHaveClass("flex-wrap")
      expect(
        screen.getByText(
          (_, el) =>
            el?.tagName === "SPAN" && el.textContent === "17:30 · Kavárna Pražírna · Praha 8",
        ),
      ).toHaveClass("min-w-0", "line-clamp-2")
    },
  )

  // Figma Karta akce/Foto
  it("grid: the big date tile with the time, place · district, the numbers and the bar", async () => {
    const { container } = await renderWithRouter(
      <EventCard
        event={withActivity(florbal)}
        variant="grid"
      />,
    )

    const photo = container.querySelector<HTMLElement>("[data-slot=event-photo]")!
    expect(within(photo).getByText("23")).toHaveClass("type-date-m")
    expect(within(photo).getByText("17:30")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Language exchange: CZ/EN/ES" })).toHaveClass(
      "type-card-title",
    )
    expect(screen.getByText("Kavárna Pražírna · Praha 8")).toBeInTheDocument()
    expect(screen.getByText("4 z 12 · min. 4")).toBeInTheDocument()
  })

  it("the organizer's own image takes the activity photo's place, with the same grade (#77)", async () => {
    const { container } = await renderWithRouter(
      <EventCard event={{ ...withActivity(florbal), imageKey: "k-plakat" }} />,
    )

    const img = container.querySelector("[data-slot=event-photo] img")!
    expect(img.getAttribute("src")).toMatch(/\/images\/k-plakat$/)
    // the row card is 104 px: the browser takes the 480 px variant (#77)
    expect(img.getAttribute("srcset")).toMatch(/\/images\/k-plakat\/small 480w/)
    expect(img).toHaveAttribute("sizes", "104px")
    expect(img).toHaveClass("saturate-86", "contrast-110")
  })

  it("its own image shows even for an activity without a library photo (#77)", async () => {
    const { container } = await renderWithRouter(
      <EventCard event={{ ...withActivity(newActivity), imageKey: "k-plakat" }} />,
    )

    expect(container.querySelector("[data-slot=event-photo] img")?.getAttribute("src")).toMatch(
      /\/images\/k-plakat$/,
    )
  })

  it("an activity without a photo in the library shows its Activity tile", async () => {
    const { container } = await renderWithRouter(<EventCard event={withActivity(newActivity)} />)

    const photo = container.querySelector<HTMLElement>("[data-slot=event-photo]")!
    expect(photo.querySelector("img")).toBeNull()
    expect(photo).toHaveClass("bg-background")
    expect(photo.querySelector(".border-tile-border")).not.toBeNull()
  })

  // DESIGN.md › Event card: selected without changing size
  it("a selected card gets a 2 px foreground ring, no new border width", async () => {
    await renderWithRouter(
      <EventCard
        event={anEvent()}
        isHighlighted
      />,
    )

    expect(screen.getByRole("article")).toHaveClass("ring-2", "ring-foreground", "border")
  })

  it("the management's card leaves the occupancy to the big bar under it (D-03)", async () => {
    const { container } = await renderWithRouter(
      <EventCard
        event={anEvent()}
        hasBar={false}
      />,
    )

    expect(container.querySelector("[data-slot=capacity-track]")).toBeNull()
  })

  it("a grid card's photo is full width on a phone, so the browser picks the big file", async () => {
    const { container } = await renderWithRouter(
      <EventCard
        event={withActivity(florbal)}
        variant="grid"
      />,
    )

    expect(container.querySelector("[data-slot=event-photo] img")).toHaveAttribute(
      "sizes",
      "(min-width: 48rem) 400px, 100vw",
    )
  })

  it("a phone's screen reader hears „chybí N“ once: the line has it, the numbers don't", async () => {
    const { container } = await renderWithRouter(
      <EventCard
        event={anEvent({ approvedCount: 3, minParticipants: 4, missingToMin: 1 })}
        variant="responsive"
        status={{ kind: "pending" }}
        rowLead="chybí 1"
        numbers="chybí 1 · 3 z 12 · min. 4"
      />,
    )

    const phoneOnly = container.querySelector(String.raw`.sr-only.md\:hidden`)
    expect(phoneOnly).toHaveTextContent("3 z 12 · min. 4")
    expect(phoneOnly).not.toHaveTextContent("chybí")
  })

  it("a cancelled event shows only its count and no bar", async () => {
    const { container } = await renderWithRouter(
      <EventCard
        event={{ ...anEvent({ approvedCount: 2, missingToMin: 2 }), status: "cancelled" }}
        variant="grid"
        status={{ kind: "cancelled" }}
      />,
    )

    expect(screen.getByText("Zrušeno")).toBeInTheDocument()
    expect(screen.getByText("2 z 12")).toBeInTheDocument()
    expect(container.querySelector("[data-slot=capacity-track]")).toBeNull()
  })

  it("a past event (its group's page, A-08e) has no bar", async () => {
    const { container } = await renderWithRouter(
      <EventCard
        event={anEvent()}
        status={{ kind: "past" }}
        rowTail="sešlo se 6"
      />,
    )

    expect(screen.getByText("Proběhlo")).toBeInTheDocument()
    expect(container.querySelector("[data-slot=capacity-track]")).toBeNull()
  })

  it("ends the row line with the distance, in Czech decimals (#57)", async () => {
    await renderWithRouter(
      <EventCard
        event={anEvent()}
        distanceKm={1.3}
      />,
    )

    expect(screen.getByText(/· 1,3 km$/)).toBeInTheDocument()
  })

  // Figma Karta akce › Skupina (#304): where it happens, at a glance — in Moje
  it("in Moje a group's event names its group under the title", async () => {
    const event = { ...anEvent(), group: { id: "grp", name: "Běžci ze Stromovky" } }
    await renderWithRouter(
      <EventCard
        event={event}
        variant="grid"
        isGroupShown
      />,
    )

    const group = screen.getByText("Běžci ze Stromovky").closest("p")!
    expect(group).toHaveTextContent("Skupina: Běžci ze Stromovky")
    const title = screen.getByRole("heading", { name: event.title })
    expect(title.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("elsewhere (/akce, the landing page, the group's page) it leaves the group out", async () => {
    const event = { ...anEvent(), group: { id: "grp", name: "Běžci ze Stromovky" } }
    await renderWithRouter(<EventCard event={event} />)

    expect(screen.queryByText("Běžci ze Stromovky")).not.toBeInTheDocument()
  })

  it("never cuts the distance off: only the place before it is truncated (#299)", async () => {
    await renderWithRouter(
      <EventCard
        event={anEvent()}
        distanceKm={22.7}
      />,
    )

    const distance = screen.getByText(/· 22,7 km$/)
    expect(distance).not.toHaveClass("truncate")
    expect(distance).toHaveClass("shrink-0")
    expect(distance.previousElementSibling).toHaveClass("truncate")
  })

  // #348: the activity on a line of its own above the title, not in the photo
  it.each(["row", "grid", "responsive"] as const)(
    "%s: the activity's icon and name above the title",
    async (variant) => {
      const { container } = await renderWithRouter(
        <EventCard
          event={withActivity(florbal)}
          variant={variant}
        />,
      )

      const line = screen.getByText("Aktivita:").parentElement!
      expect(line).toHaveTextContent("Aktivita: Florbal")
      expect(line.querySelector("svg")).toHaveAttribute("aria-hidden")
      // first on screen, right after the heading in the DOM: the title is heard first (review #397)
      expect(line).toHaveClass("order-first")
      expect(screen.getByRole("heading").compareDocumentPosition(line)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      expect(
        within(container.querySelector<HTMLElement>("[data-slot=event-photo]")!).queryByText(
          "Florbal",
        ),
      ).toBeNull()
    },
  )

  // QA-06, N43: the viewer's own place has one fixed place on the card
  it.each(["row", "grid", "responsive"] as const)(
    "%s: going is a „Jdu“ sticker on the photo, said to a screen reader in the card",
    async (variant) => {
      const { container } = await renderWithRouter(
        <EventCard
          event={anEvent({ viewerRole: "approved" })}
          variant={variant}
        />,
      )

      const photo = container.querySelector<HTMLElement>("[data-slot=event-photo]")!
      expect(within(photo).getByText("Jdu")).toHaveAttribute("data-slot", "going-sticker")
      expect(photo).toHaveAttribute("aria-hidden")
      expect(screen.getAllByText("Jdu").filter((node) => !photo.contains(node))).toHaveLength(1)
    },
  )

  it("waiting for approval: „Čeká na schválení“ on a line of its own", async () => {
    await renderWithRouter(<EventCard event={anEvent({ viewerRole: "pending" })} />)

    expect(screen.getByText("Čeká na schválení").parentElement!.tagName).toBe("P")
  })

  it("the organizer: „Pořádám“ on a line of its own, the occupancy beside it stays", async () => {
    await renderWithRouter(<EventCard event={anEvent({ viewerRole: "organizer" })} />)

    expect(screen.getByText("Pořádám")).toHaveAttribute("data-slot", "card-tag")
    expect(screen.getByText("8 volných míst")).toBeInTheDocument()
  })

  // Verča 5. 12.: free spots aren't news to who goes or waits; people missing still are
  it.each(["approved", "pending"] as const)(
    "%s with enough people: no occupancy",
    async (viewerRole) => {
      const { container } = await renderWithRouter(<EventCard event={anEvent({ viewerRole })} />)

      expect(screen.queryByText("8 volných míst")).toBeNull()
      expect(container.querySelector("[data-slot=capacity-track]")).toBeNull()
    },
  )

  it("waiting for approval on an event that filled: „Plno“ stays, it's news (review #599)", async () => {
    await renderWithRouter(
      <EventCard
        event={anEvent({
          viewerRole: "pending",
          maxParticipants: 8,
          approvedCount: 8,
          freeSpots: 0,
          isFull: true,
        })}
      />,
    )

    expect(screen.getByText("Plno")).toBeInTheDocument()
  })

  it("going while people are missing: „Chybí N“ stays", async () => {
    await renderWithRouter(
      <EventCard event={anEvent({ viewerRole: "approved", missingToMin: 2, approvedCount: 2 })} />,
    )

    expect(screen.getByText("Chybí 2")).toBeInTheDocument()
  })

  it.each([null, undefined])("signed out (%s): nothing personal", async (viewerRole) => {
    const { container } = await renderWithRouter(<EventCard event={anEvent({ viewerRole })} />)

    expect(container.querySelector("[data-slot=card-tag]")).toBeNull()
    expect(container.querySelector("[data-slot=going-sticker]")).toBeNull()
  })

  it("where the badge already is the user's place (Moje), no second „Jdu“", async () => {
    await renderWithRouter(
      <EventCard
        event={anEvent({ viewerRole: "approved" })}
        status={{ kind: "going" }}
      />,
    )

    expect(screen.getAllByText("Jdu")).toHaveLength(1)
    expect(screen.queryByText("Jdu", { selector: "[data-slot=going-sticker]" })).toBeNull()
  })

  it("a past or cancelled event shows no role", async () => {
    const { container } = await renderWithRouter(
      <>
        <EventCard
          event={anEvent({ viewerRole: "approved" })}
          status={{ kind: "past" }}
        />
        <EventCard event={{ ...anEvent({ viewerRole: "organizer" }), status: "cancelled" }} />
      </>,
    )

    expect(container.querySelector("[data-slot=card-tag]")).toBeNull()
    expect(container.querySelector("[data-slot=going-sticker]")).toBeNull()
  })

  // QA-13: from the data, never from the title
  it.each([
    ["membersOnly", { membersOnly: true }],
    ["visibility", { visibility: "members" as const }],
  ])("members-only (%s): „Jen pro členy“ on every variant", async (_from, flag) => {
    for (const variant of ["row", "grid", "responsive"] as const) {
      const { unmount } = await renderWithRouter(
        <EventCard
          event={{ ...anEvent({ title: "Volejbal" }), ...flag }}
          variant={variant}
        />,
      )
      expect(
        screen.getByText("Jen pro členy").closest("[data-slot=event-properties]"),
      ).toHaveAttribute("data-slot", "event-properties")
      unmount()
    }
  })

  it("a public event has no visibility tag", async () => {
    await renderWithRouter(<EventCard event={anEvent({ membersOnly: false })} />)

    expect(screen.queryByText("Jen pro členy")).toBeNull()
  })

  it("the properties are one line under the place, the viewer's place under them (N43)", async () => {
    await renderWithRouter(
      <EventCard event={anEvent({ viewerRole: "pending", membersOnly: true, isPromoted: true })} />,
    )

    const properties = screen.getByText("Topováno").closest("[data-slot=event-properties]")!
    expect(properties).toHaveTextContent("Topováno, Jen pro členy")
    const place = screen.getByText("Čeká na schválení")
    expect(
      properties.compareDocumentPosition(place) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  // PO-04 (#532): „Od dobře hodnocených“ says why the event is there
  it.each(["row", "grid", "responsive"] as const)(
    "%s: the organizer's rating with its count, when the API gives it",
    async (variant) => {
      await renderWithRouter(
        <EventCard
          event={{ ...anEvent(), organizerRating: { average: 4.6, count: 12 } }}
          variant={variant}
        />,
      )

      expect(screen.getByText("Organizátor · ★ 4,6 (12 hodnocení)")).toBeInTheDocument()
    },
  )

  it("the rating line goes under the properties and over the occupancy", async () => {
    await renderWithRouter(
      <EventCard
        event={{
          ...anEvent({ membersOnly: true }),
          organizerRating: { average: 4.6, count: 12 },
        }}
        variant="grid"
      />,
    )

    const tags = screen.getByText("Jen pro členy")
    const rating = screen.getByText("Organizátor · ★ 4,6 (12 hodnocení)")
    const numbers = screen.getByText("8 volných míst")
    expect(rating).toHaveClass("basis-full", "text-muted-foreground")
    expect(tags.compareDocumentPosition(rating) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(rating.compareDocumentPosition(numbers) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("no rating line without it", async () => {
    await renderWithRouter(<EventCard event={anEvent()} />)

    expect(screen.queryByText(/hodnocení/)).not.toBeInTheDocument()
  })

  it("promoted to the viewer (#104) says „Propagováno“, one paid label even when topped too", async () => {
    await renderWithRouter(
      <EventCard event={{ ...anEvent(), isPromoted: true, isRecommended: true }} />,
    )
    expect(screen.getByText("Propagováno")).toBeInTheDocument()
    expect(screen.queryByText("Topováno")).not.toBeInTheDocument()
  })

  it("a topped event without a recommendation keeps „Topováno“", async () => {
    await renderWithRouter(<EventCard event={{ ...anEvent(), isPromoted: true }} />)
    expect(screen.getByText("Topováno")).toBeInTheDocument()
    expect(screen.queryByText("Propagováno")).not.toBeInTheDocument()
  })
})

// #80, Figma Karta akce/Záložka: the bookmark beside the card's link, never inside it
describe("EventCard: the bookmark (#80)", () => {
  it("named by the event, pressed when saved, its own target outside the link", async () => {
    const onSavedChange = vi.fn()
    await renderWithRouter(
      <EventCard
        event={anEvent({ title: "Lezení" })}
        save={{ isSaved: true, isPending: false, onSavedChange }}
      />,
    )

    const bookmark = screen.getByRole("button", { name: "Uložit akci Lezení" })
    expect(bookmark).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByRole("link", { name: "Lezení" })).not.toContainElement(bookmark)
    await userEvent.click(bookmark)
    expect(onSavedChange).toHaveBeenCalledWith(false)
  })

  it("none without it (a visitor, Moje's other tabs)", async () => {
    await renderWithRouter(<EventCard event={anEvent({ title: "Lezení" })} />)

    expect(screen.queryByRole("button", { name: /Uložit akci/ })).not.toBeInTheDocument()
  })
})
