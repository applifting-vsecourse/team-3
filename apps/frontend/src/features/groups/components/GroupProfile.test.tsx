import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { expectValidDescriptionList } from "@/test/expectValidDescriptionList"
import { renderWithRouter } from "@/test/renderWithRouter"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { GroupProfile } from "@/features/groups/components/GroupProfile"

const group: GroupDetail = {
  id: "g-deskovky",
  name: "Deskovky Vinohrady",
  type: "closed",
  activity: {
    id: "a-deskove-hry",
    slug: "deskove-hry",
    name: "Deskové hry",
    category: { id: "c-hry", slug: "hry", name: "Hry", icon: "dice" },
  },
  locality: { id: "l-praha-2", slug: "praha-2", name: "Praha 2" },
  memberCount: 5,
  description: "Uzavřená parta na euro hry.",
  status: "active",
  admins: [{ id: "u-lucie", nickname: "Lucie Svobodová", fullName: null }],
  viewerMembership: null,
}

// the membership action uses mutations
const withQueryClient = (ui: ReactElement) => (
  <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>
)

const profile = (overrides: Partial<GroupDetail> = {}, report?: ReactElement) =>
  withQueryClient(
    <GroupProfile
      group={{ ...group, ...overrides }}
      isSignedIn
      signInFrom="%2Fskupiny%2Fg-deskovky"
      report={report}
    />,
  )

describe("GroupProfile", () => {
  it.each([true, false])(
    "puts what the page gives as „similar“ last under the content, on desktop and on a phone (#361, %s)",
    async (isDesktop) => {
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: isDesktop,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
      await renderWithRouter(
        withQueryClient(
          <GroupProfile
            group={group}
            isSignedIn
            signInFrom="%2Fskupiny%2Fg-deskovky"
            similar={<section aria-label="Podobné skupiny">Podobné</section>}
          />,
        ),
      )

      const similar = screen.getByRole("region", { name: "Podobné skupiny" })
      const about = screen.getByRole("heading", { name: /O skupině/ })
      expect(about.compareDocumentPosition(similar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // not a part of this group's article, for a screen reader (review #637)
      expect(similar.closest("article")).toBeNull()
      vi.unstubAllGlobals()
    },
  )

  it("shows activity, locality, type, approved members, admins and description (A-08)", async () => {
    const { container } = await renderWithRouter(profile())

    expect(
      screen.getByRole("heading", { level: 1, name: "Deskovky Vinohrady" }),
    ).toBeInTheDocument()
    expect(screen.getByText("Deskové hry")).toBeInTheDocument()
    expect(screen.getByText("Praha 2")).toBeInTheDocument()
    expect(screen.getByText("Neveřejná – správce schvaluje žádosti")).toBeInTheDocument()
    expect(screen.getByText("5 členů")).toBeInTheDocument()
    expect(screen.getByText("Lucie Svobodová")).toBeInTheDocument()
    expect(screen.getByText("Uzavřená parta na euro hry.")).toBeInTheDocument()
    expectValidDescriptionList(container.querySelector("dl")!)
  })

  it("the band says the type, the locality and the members in one line (A-08, A-08d)", async () => {
    await renderWithRouter(profile())

    expect(screen.getByText("Neveřejná skupina · Praha 2 · 5 členů")).toBeInTheDocument()
  })

  it("the main action follows the viewer's membership", async () => {
    const { rerender } = await renderWithRouter(profile())
    expect(screen.getByRole("button", { name: "Požádat o členství" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Spravovat skupinu" })).not.toBeInTheDocument()

    rerender(profile({ viewerMembership: { role: "admin", status: "active" } }))
    expect(screen.getByRole("link", { name: "Spravovat skupinu" })).toHaveAttribute(
      "href",
      "/skupiny/g-deskovky/sprava",
    )
  })

  it("without a description there is no empty „O skupině“", async () => {
    await renderWithRouter(profile({ description: null }))
    expect(screen.queryByRole("heading", { name: "O skupině" })).not.toBeInTheDocument()
  })

  it("an admin's name under „Spravuje“ leads to their public profile (#289)", async () => {
    await renderWithRouter(profile())

    expect(screen.getByRole("link", { name: "Lucie Svobodová" })).toHaveAttribute(
      "href",
      "/uzivatele/u-lucie",
    )
  })
})

describe("GroupProfile — „Nahlásit skupinu“ (#67)", () => {
  it("the page's report link comes after the group's content, before the action bar", async () => {
    await renderWithRouter(profile({}, <button type="button">Nahlásit skupinu</button>))

    const report = screen.getByRole("button", { name: "Nahlásit skupinu" })
    expect(report).toBeInTheDocument()
    // after „O skupině“ in reading order, as „Nahlásit akci“ ends the event's detail (A-05r)
    expect(
      screen.getByText(group.description!).compareDocumentPosition(report) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it("a member's state is a tag in the band (N1); a blocked one has none", async () => {
    const { unmount } = await renderWithRouter(
      withQueryClient(
        <GroupProfile
          group={{ ...group, viewerMembership: { role: "member", status: "active" } }}
          isSignedIn
          signInFrom="%2Fskupiny%2Fg-deskovky"
        />,
      ),
    )
    const tag = screen.getByText("Jsi členem")
    expect(tag).toHaveAttribute("data-slot", "card-tag")
    expect(tag.closest("[data-page-band]")).not.toBeNull()
    unmount()

    await renderWithRouter(
      withQueryClient(
        <GroupProfile
          group={{ ...group, viewerMembership: { role: "member", status: "blocked" } }}
          isSignedIn
          signInFrom="%2Fskupiny%2Fg-deskovky"
        />,
      ),
    )
    expect(screen.queryByText("Jsi členem")).not.toBeInTheDocument()
  })

  // #63: the upozornění about the block leads here; the page says why there are no events
  it("someone the group blocked sees why instead of its events, and no action", async () => {
    await renderWithRouter(
      withQueryClient(
        <GroupProfile
          group={{ ...group, viewerMembership: { role: "member", status: "blocked" } }}
          isSignedIn
          signInFrom="%2Fskupiny%2Fg-deskovky"
          events={<section aria-label="Akce skupiny" />}
        />,
      ),
    )

    expect(screen.getByText("Akce skupiny nevidíš")).toBeInTheDocument()
    expect(screen.getByText(/Správa skupiny tě zablokovala\./)).toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Akce skupiny" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Požádat|Přidat se/ })).not.toBeInTheDocument()
  })

  it("anyone else gets the group's events, no notice", async () => {
    await renderWithRouter(
      withQueryClient(
        <GroupProfile
          group={group}
          isSignedIn
          signInFrom="%2Fskupiny%2Fg-deskovky"
          events={<section aria-label="Akce skupiny" />}
        />,
      ),
    )

    expect(screen.getByRole("region", { name: "Akce skupiny" })).toBeInTheDocument()
    expect(screen.queryByText("Akce skupiny nevidíš")).not.toBeInTheDocument()
  })
})
