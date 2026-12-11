import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import { InviteInvalid } from "@/features/invites/components/InviteInvalid"

describe("„Pozvánka už neplatí“ (#554)", () => {
  it("says so and what to do, a visitor can still sign up or browse", async () => {
    await renderWithRouter(<InviteInvalid isVisitor />)

    expect(
      screen.getByRole("heading", { level: 1, name: "Pozvánka už neplatí" }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        "Odkaz je neplatný, nebo ho mezitím nahradil nový. Popros o aktuální odkaz toho, od koho ho máš.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Zaregistrovat se" })).toHaveAttribute(
      "href",
      "/signup",
    )
    expect(screen.getByRole("link", { name: "Procházet akce" })).toHaveAttribute("href", "/akce")
  })

  it.each([
    ["signed in", false],
    ["while the session loads", undefined],
  ])("%s: no sign-up offered, the events are the way on", async (_, isVisitor) => {
    await renderWithRouter(<InviteInvalid isVisitor={isVisitor} />)

    expect(screen.queryByRole("link", { name: "Zaregistrovat se" })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Procházet akce" })).toBeInTheDocument()
  })

  const SPENT = "Přes každou pozvánku se přidá jen jeden člověk."

  it("a group's used-up invite leads to the group's page, to ask to join there (#742)", async () => {
    await renderWithRouter(
      <InviteInvalid
        isVisitor={false}
        description={SPENT}
        browse={{ to: "/skupiny", label: "Procházet skupiny" }}
        groupId="g-florbal"
      />,
    )

    expect(screen.getByText(SPENT)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Na stránku skupiny" })).toHaveAttribute(
      "href",
      "/skupiny/g-florbal",
    )
    expect(screen.queryByRole("link", { name: "Procházet skupiny" })).not.toBeInTheDocument()
  })
})
