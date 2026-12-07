import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { RatingWords, ReportedRating } from "@/features/admin/api/reportQueueApi"

import { ReportedRatingText } from "./ReportedRating"

const person = (id: string, name: string, isGone = false) => ({ id, name, isGone })

const eventRating: ReportedRating = {
  stars: 1,
  organizerStars: 2,
  comment: "Organizátor nepřišel.",
  author: person("p2", "Lukáš Černý"),
  participant: null,
  isOnPublicProfile: false,
  event: { id: "e2", title: "Deskovky" },
}

const participantRating: ReportedRating = {
  stars: 1,
  organizerStars: null,
  comment: "Nespolehlivý.",
  author: person("org", "Marek Dvořák"),
  participant: person("p3", "Tereza Malá"),
  isOnPublicProfile: true,
  event: { id: "e3", title: "Volejbal" },
}

const show = (rating: ReportedRating | null, reported: RatingWords | null) =>
  renderWithRouter(
    <ReportedRatingText
      rating={rating}
      reported={reported}
    />,
  )

// the rules of the old AdminReports test, kept for the queue's rating (#67, review #605, #698)
describe("ReportedRatingText (#67)", () => {
  it("a participant's rating on a public profile links the profile, the event and the author", async () => {
    await show(participantRating, participantRating)

    expect(screen.getByRole("link", { name: "Tereza Malá" })).toHaveAttribute(
      "href",
      "/uzivatele/p3",
    )
    expect(screen.getByRole("link", { name: "Volejbal" })).toHaveAttribute("href", "/akce/e3")
    expect(screen.getByRole("link", { name: "Marek Dvořák" })).toBeInTheDocument()
    expect(screen.getByText("★ 1 „Nespolehlivý.“")).toBeInTheDocument()
  })

  it("a participant's rating at a members-only event: the name, the link is the event (review #605)", async () => {
    await show({ ...participantRating, isOnPublicProfile: false }, null)

    expect(screen.getByText(/Hodnocení účastníka Tereza Malá na akci/)).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Tereza Malá" })).toBeNull()
    expect(screen.getByRole("link", { name: "Volejbal" })).toBeInTheDocument()
  })

  it("an author whose account is gone is a name, not a link", async () => {
    await show({ ...eventRating, author: person("p2", "Smazaný účet", true) }, null)

    expect(screen.getByText(/od Smazaný účet/)).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Smazaný účet" })).toBeNull()
  })

  it("unchanged since reported: the text once, without „Nahlášeno“", async () => {
    await show(eventRating, eventRating)

    expect(
      screen.getByText("akce ★ 1 · organizátor ★ 2 „Organizátor nepřišel.“"),
    ).toBeInTheDocument()
    expect(screen.queryByText("Nahlášeno:")).toBeNull()
  })

  it("edited since reported: what was reported and what it says now", async () => {
    await show({ ...eventRating, stars: 3, comment: null }, eventRating)

    expect(screen.getByText("Nahlášeno:").parentElement).toHaveTextContent(
      "Nahlášeno: akce ★ 1 · organizátor ★ 2 „Organizátor nepřišel.“",
    )
    expect(screen.getByText("Teď:").parentElement).toHaveTextContent(
      "Teď: akce ★ 3 · organizátor ★ 2 · bez komentáře",
    )
  })

  it("a deleted rating keeps what was reported", async () => {
    await show(null, eventRating)

    expect(screen.getByText("Hodnocení už neexistuje")).toBeInTheDocument()
    expect(screen.getByText("Nahlášeno:").parentElement).toHaveTextContent(
      "„Organizátor nepřišel.“",
    )
  })

  it("a deleted rating reported before snapshots were kept is a line", async () => {
    await show(null, null)

    expect(screen.getByText("Hodnocení už neexistuje")).toBeInTheDocument()
    expect(screen.queryByText("Nahlášeno:")).toBeNull()
    expect(screen.queryByRole("link")).toBeNull()
  })
})
