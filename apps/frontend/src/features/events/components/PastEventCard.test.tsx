import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { PastEventCard } from "@/features/events/components/PastEventCard"
import { anEvent } from "@/features/events/test/anEvent"

const volleyball = () => {
  const event = anEvent({ approvedCount: 5 })
  return {
    ...event,
    activity: {
      id: "a-volejbal",
      slug: "volejbal",
      name: "Volejbal",
      category: event.activity.category,
    },
  }
}

// Figma Karta akce/Proběhlá řádek
describe("PastEventCard", () => {
  it("given: „Proběhlo“, how many came and the user's stars; photo desaturated, tile neutral", async () => {
    const { container } = await renderWithRouter(
      <PastEventCard
        event={volleyball()}
        rating={{ kind: "given", stars: 5 }}
      />,
    )

    expect(screen.getByText("Proběhlo")).toBeInTheDocument()
    expect(screen.getByText("Sešlo se 5 lidí · tvoje ★ 5")).toBeInTheDocument()
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === "P" && el.textContent === "Pá 23. 10. · Kavárna Pražírna · Praha 8",
      ),
    ).toBeInTheDocument()
    // the day once, in its <time>, not again in a hidden copy (QA-16)
    expect(container.querySelectorAll("time")).toHaveLength(1)
    expect(screen.getByText("Pá 23. 10.").tagName).toBe("TIME")
    expect(container.querySelector("img")).toHaveClass("saturate-40")
    expect(screen.getByText("23").parentElement).toHaveClass("bg-muted")
    expect(container.querySelector("[data-slot=capacity-track]")).toBeNull()
  })

  it("below its minimum: „Nekonalo se“, why, and nothing to rate (#61)", async () => {
    await renderWithRouter(
      <PastEventCard
        event={{ ...volleyball(), approvedCount: 2, missingToMin: 2 }}
        rating={{ kind: "open" }}
        rateAction={<a href="/akce/e1/hodnoceni">Ohodnotit</a>}
      />,
    )

    expect(screen.getByText("Nekonalo se")).toBeInTheDocument()
    expect(screen.getByText("Do minima chyběli 2 lidé")).toBeInTheDocument()
    expect(screen.queryByText("Proběhlo")).not.toBeInTheDocument()
    expect(screen.queryByText("Ohodnotit")).not.toBeInTheDocument()
  })

  it("open: the page's „Ohodnotit“ link", async () => {
    await renderWithRouter(
      <PastEventCard
        event={volleyball()}
        rating={{ kind: "open" }}
        rateAction={<a href="/hodnoceni">Ohodnotit</a>}
      />,
    )

    expect(screen.getByText("Sešlo se 5 lidí")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Ohodnotit" })).toBeInTheDocument()
  })

  it("opens the event's detail; without it where the detail isn't for everyone (review #315)", async () => {
    const { unmount } = await renderWithRouter(<PastEventCard event={volleyball()} />)
    expect(screen.getByRole("link", { name: volleyball().title })).toHaveAttribute(
      "href",
      `/akce/${volleyball().id}`,
    )
    unmount()

    await renderWithRouter(
      <PastEventCard
        event={volleyball()}
        isLinked={false}
      />,
    )
    expect(screen.getByRole("heading", { name: volleyball().title })).toBeInTheDocument()
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it("below its minimum but not over yet: it may still fill up, no „Nekonalo se“ (review #322)", async () => {
    const event = { ...volleyball(), approvedCount: 2, missingToMin: 2 }
    await renderWithRouter(
      <PastEventCard
        event={event}
        now={new Date(event.startsAt.getTime() - 60 * 60 * 1000)}
      />,
    )

    expect(screen.queryByText("Nekonalo se")).not.toBeInTheDocument()
    expect(screen.queryByText(/Do minima/)).not.toBeInTheDocument()
  })

  it("exactly the minimum took place", async () => {
    await renderWithRouter(
      <PastEventCard event={{ ...volleyball(), approvedCount: 4, missingToMin: 0 }} />,
    )

    expect(screen.getByText("Proběhlo")).toBeInTheDocument()
    expect(screen.getByText("Sešli se 4 lidé")).toBeInTheDocument()
  })

  it("cancelled: „Zrušeno“ and that it didn't take place, from the event's status", async () => {
    await renderWithRouter(
      <PastEventCard
        event={{ ...volleyball(), status: "cancelled" }}
        // whatever the rating says, a cancelled event has nothing to rate
        rating={{ kind: "open" }}
        rateAction={<a href="/hodnoceni">Ohodnotit</a>}
      />,
    )

    expect(screen.getByText("Zrušeno")).toBeInTheDocument()
    expect(screen.getByText("Akce se nekonala")).toBeInTheDocument()
    expect(screen.queryByText(/Sešlo se/)).not.toBeInTheDocument()
    expect(screen.queryByText("Proběhlo")).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Ohodnotit" })).not.toBeInTheDocument()
  })

  it("adds the page's detail after how many came, e.g. the event's rating (#179)", async () => {
    await renderWithRouter(
      <PastEventCard
        event={volleyball()}
        rating={{ kind: "open" }}
        detail="★ 4,5 (3 hodnocení)"
      />,
    )

    expect(screen.getByText("Sešlo se 5 lidí · ★ 4,5 (3 hodnocení)")).toBeInTheDocument()
  })

  // #370: beside „Ohodnotit“ on a phone, „Sešli se 4 lidé“ broke in two or was cut off
  it("keeps a number with its words, so the count never breaks in two", async () => {
    await renderWithRouter(
      <PastEventCard
        event={anEvent({ approvedCount: 4, missingToMin: 0 })}
        rating={{ kind: "given", stars: 5 }}
        now={new Date("2030-01-01T00:00:00Z")}
      />,
    )

    const attendance = screen.getByText("Sešli se 4 lidé · tvoje ★ 5")
    expect(attendance.textContent).toBe("Sešli se 4 lidé · tvoje ★ 5")
    expect(attendance).not.toHaveClass("truncate", "line-clamp-2")
    expect(attendance.parentElement).toHaveClass("flex-wrap")
  })

  // review #395: with every space unbreakable this ran out of a 320 px card
  it("a long part may still break between words", async () => {
    await renderWithRouter(
      <PastEventCard
        event={anEvent({ approvedCount: 2, missingToMin: 10 })}
        now={new Date("2030-01-01T00:00:00Z")}
      />,
    )

    const attendance = screen.getByText(/^Do minima/)
    // „Do minima“ breaks like any words, the number stays with the words around it
    expect(attendance.textContent).toBe("Do minima chybělo 10 lidí")
  })

  // #348: as on the event card
  it("shows the activity above the title", async () => {
    const event = anEvent()
    await renderWithRouter(<PastEventCard event={event} />)

    const line = screen.getByText("Aktivita:").parentElement!
    expect(line).toHaveTextContent(`Aktivita: ${event.activity.name}`)
    // first on screen, right after the heading in the DOM (review #397)
    expect(line).toHaveClass("order-first")
    expect(screen.getByRole("heading", { name: event.title }).compareDocumentPosition(line)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })
})
