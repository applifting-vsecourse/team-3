import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { BackLink } from "./BackLink"
import { backLabel, forgetHistory, rememberHistoryEntry } from "./backTarget"

const back = (
  <BackLink
    to="/akce"
    fallbackLabel="Všechny akce"
    label="Akce"
  />
)

describe("BackLink (N9, #187)", () => {
  afterEach(forgetHistory)

  it("is named after the page it returns to — Moje akce, not a fixed „Akce“", async () => {
    rememberHistoryEntry(0, "/moje/akce")
    await renderWithRouter(back, { url: "/akce/e1", previous: ["/moje/akce"] })

    expect(screen.getByRole("link", { name: "Moje akce" })).toBeInTheDocument()
  })

  it("leads where its name says — the previous page with its filters (QA-02)", async () => {
    rememberHistoryEntry(0, "/akce", "/akce?lokalita=praha-8")
    await renderWithRouter(back, { url: "/akce/e1", previous: ["/akce?lokalita=praha-8"] })

    expect(screen.getByRole("link", { name: "Akce" })).toHaveAttribute(
      "href",
      "/akce?lokalita=praha-8",
    )
  })

  it("Úvod leads to Úvod, not to the list (QA-02)", async () => {
    rememberHistoryEntry(0, "/")
    await renderWithRouter(back, { url: "/akce/e1", previous: ["/"] })

    expect(screen.getByRole("link", { name: "Úvod" })).toHaveAttribute("href", "/")
  })

  it("a page without a name says „Zpět“ and still leads there", async () => {
    rememberHistoryEntry(0, "/akce/nova")
    await renderWithRouter(back, { url: "/akce/e1", previous: ["/akce/nova"] })

    expect(screen.getByRole("link", { name: "Zpět" })).toHaveAttribute("href", "/akce/nova")
  })

  it("a click goes back in the history", async () => {
    rememberHistoryEntry(0, "/akce", "/akce?lokalita=praha-8")
    const { router } = await renderWithRouter(back, {
      url: "/akce/e1",
      previous: ["/akce?lokalita=praha-8"],
    })

    await userEvent.click(screen.getByRole("link", { name: "Akce" }))

    await waitFor(() => expect(router.state.location.href).toBe("/akce?lokalita=praha-8"))
    expect(router.history.length).toBe(2)
  })

  it("falls back to `to` where the previous page isn't known (after a reload)", async () => {
    await renderWithRouter(back, { url: "/akce/e1", previous: ["/moje/akce"] })

    expect(screen.getByRole("link", { name: "Akce" })).toHaveAttribute("href", "/akce")
  })

  it("without history (a shared link) leads to `to`, named by `label`", async () => {
    await renderWithRouter(back, { url: "/akce/e1" })

    expect(screen.getByRole("link", { name: "Akce" })).toHaveAttribute("href", "/akce")
  })

  it("keeps the search of `to`, e.g. the chip of Moje akce (#367)", async () => {
    await renderWithRouter(
      <BackLink
        to="/moje/akce"
        search={{ tab: "probehle" }}
        fallbackLabel="Proběhlé akce"
      />,
      { url: "/akce/e1/hodnoceni" },
    )

    expect(screen.getByRole("link", { name: "Proběhlé akce" })).toHaveAttribute(
      "href",
      "/moje/akce?tab=probehle",
    )
  })
})

describe("backLabel", () => {
  it.each([
    ["/", "Úvod"],
    ["/akce", "Akce"],
    ["/moje/akce", "Moje akce"],
    ["/moje/skupiny", "Moje skupiny"],
    ["/skupiny", "Skupiny"],
    ["/skupiny/g1", "Skupina"],
    ["/akce/e1", "Detail akce"],
    ["/akce/e1/sprava", "Správa akce"],
    ["/skupiny/g1/sprava", "Správa skupiny"],
    ["/profil", "Profil"],
    ["/profil/pratele", "Lidé, které znám"],
    ["/upozorneni", "Upozornění"],
  ])("%s → „%s“", (pathname, label) => {
    expect(backLabel(pathname)).toBe(label)
  })

  it("a form or an unknown page says „Zpět“ instead", () => {
    expect(backLabel("/akce/nova")).toBeUndefined()
    expect(backLabel("/skupiny/nova")).toBeUndefined()
    expect(backLabel("/akce/e1/upravit")).toBeUndefined()
    expect(backLabel(undefined)).toBeUndefined()
  })
})
