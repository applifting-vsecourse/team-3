import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { ROUTES } from "@/app/routes"
import { Breadcrumbs, shortCrumbLabel, type Crumb } from "@/components/Breadcrumbs/Breadcrumbs"
import { renderWithRouter } from "@/test/renderWithRouter"

const moje: Crumb = { label: "Moje", to: ROUTES.myEvents }
const past: Crumb = { label: "Proběhlé", to: ROUTES.myEvents, search: { tab: "probehle" } }
const longEvent: Crumb = {
  label: "Běžci ze Stromovky – večerní okruh kolem Letné",
  to: ROUTES.eventDetail,
  params: { eventId: "e1" },
}

const nav = () => screen.getByRole("navigation", { name: "Drobečková navigace" })

describe("Breadcrumbs (N27)", () => {
  it("each part is a link, „›“ between them only for the eye", async () => {
    await renderWithRouter(
      <Breadcrumbs
        crumbs={[
          { label: "Skupiny", to: ROUTES.groups },
          { ...longEvent, label: "Florbal" },
        ]}
      />,
    )

    expect(
      within(nav())
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Skupiny", "Florbal"])
    for (const separator of within(nav()).getAllByText("›")) {
      expect(separator).toHaveAttribute("aria-hidden")
    }
  })

  it("a long part ends in „…“ for the eye, its whole name for a screen reader and in title", async () => {
    await renderWithRouter(<Breadcrumbs crumbs={[moje, longEvent]} />)

    const link = within(nav()).getByRole("link", { name: longEvent.label })
    expect(link).toHaveAttribute("title", longEvent.label)
    expect(link).toHaveTextContent(shortCrumbLabel(longEvent.label)!)
    expect(shortCrumbLabel(longEvent.label)!.length).toBeLessThanOrEqual(28)
    expect(shortCrumbLabel("Florbal")).toBeUndefined()
  })

  it("from four parts the middle folds into „…“, which opens the whole path", async () => {
    await renderWithRouter(
      <Breadcrumbs crumbs={[moje, { ...past, label: "Akce" }, past, longEvent]} />,
    )

    const more = within(nav()).getByRole("button", { name: "Zobrazit celou cestu" })
    expect(within(nav()).getByText("Proběhlé").closest("li")).toHaveClass("hidden")
    await userEvent.click(more)
    expect(within(nav()).getByText("Proběhlé").closest("li")).not.toHaveClass("hidden")
    expect(within(nav()).queryByRole("button")).toBeNull()
  })

  it("three parts fold only on a phone", async () => {
    await renderWithRouter(<Breadcrumbs crumbs={[moje, past, longEvent]} />)

    expect(within(nav()).getByText("Proběhlé").closest("li")).toHaveClass("max-md:hidden")
    expect(
      within(nav()).getByRole("button", { name: "Zobrazit celou cestu" }).closest("li"),
    ).toHaveClass("md:hidden")
  })
})
