import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { renderWithRouter } from "@/test/renderWithRouter"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"

import { GroupProfile } from "./GroupProfile"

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

const stubDesktop = () =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: true,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))

const band = () => within(document.querySelector<HTMLElement>("[data-page-band]")!)

afterEach(() => {
  vi.unstubAllGlobals()
})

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

  it("the band says everything about the group once; no block of facts under it (#98)", async () => {
    const { container } = await renderWithRouter(
      profile({ rating: { average: 4.6, count: 11 }, admins: group.admins }),
    )

    expect(
      band().getByRole("heading", { level: 1, name: "Deskovky Vinohrady" }),
    ).toBeInTheDocument()
    expect(band().getByText("Deskové hry")).toBeInTheDocument()
    expect(
      band()
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(
      expect.arrayContaining([
        "5 členů",
        "Lokalita: Praha 2",
        "Průměrné hodnocení: 4,6 (11 hodnocení)",
      ]),
    )
    expect(container.querySelector("dl")).toBeNull()
    expect(screen.getAllByText("5 členů")).toHaveLength(1)
    expect(screen.getByText("Lucie Svobodová")).toBeInTheDocument()
    expect(screen.getByText("Uzavřená parta na euro hry.")).toBeInTheDocument()
  })

  it("a member of a deactivated group still sees they were in it", async () => {
    await renderWithRouter(
      profile({ status: "inactive", viewerMembership: { role: "member", status: "active" } }),
    )

    expect(band().getByText("Jsi členem")).toBeInTheDocument()
  })

  it("without ratings it says so, never a 0", async () => {
    await renderWithRouter(profile({ rating: { average: null, count: 0 } }))

    expect(screen.getByText("Zatím bez hodnocení")).toBeInTheDocument()
    expect(screen.queryByText(/\(0 hodnocení\)/)).not.toBeInTheDocument()
  })

  it("an API without the rating yet: no claim about it", async () => {
    await renderWithRouter(profile())

    expect(screen.queryByText(/hodnocení/)).not.toBeInTheDocument()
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

describe("GroupProfile on desktop (#98)", () => {
  it.each([
    ["a non-member", {}, "button", "Požádat o členství"],
    [
      "a member",
      { viewerMembership: { role: "member", status: "active" } },
      "button",
      "Sdílet pozvánku",
    ],
    [
      "an admin",
      { viewerMembership: { role: "admin", status: "active" } },
      "link",
      "Spravovat skupinu",
    ],
  ] as const)("%s has the main action in the band", async (_, overrides, role, name) => {
    stubDesktop()
    await renderWithRouter(profile(overrides))

    expect(band().getByRole(role, { name })).toBeInTheDocument()
    expect(screen.getAllByRole(role, { name })).toHaveLength(1)
  })

  it.each([
    [
      "a waiting request",
      { viewerMembership: { role: "member", status: "pending" } },
      "Žádost čeká na schválení",
    ],
    ["paused recruiting", { recruitingPaused: true }, "Skupina teď nenabírá nové členy"],
  ] as const)("%s: no action in the band, why before „O skupině“", async (_, overrides, title) => {
    stubDesktop()
    await renderWithRouter(profile(overrides))

    expect(
      band().queryByRole("button", { name: /Přidat|Požádat|Stáhnout/ }),
    ).not.toBeInTheDocument()
    expect(
      screen
        .getByText(title)
        .compareDocumentPosition(screen.getByRole("heading", { name: "O skupině" })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it("a member leaves, an admin founds an event, outside the band", async () => {
    stubDesktop()
    const { rerender } = await renderWithRouter(
      profile({ viewerMembership: { role: "member", status: "active" } }),
    )
    expect(screen.getByRole("button", { name: "Odejít ze skupiny" })).toBeInTheDocument()
    expect(band().queryByRole("button", { name: "Odejít ze skupiny" })).not.toBeInTheDocument()

    rerender(profile({ viewerMembership: { role: "admin", status: "active" } }))
    expect(screen.getByRole("link", { name: "Založit akci skupiny" })).toBeInTheDocument()
    expect(band().queryByRole("link", { name: "Založit akci skupiny" })).not.toBeInTheDocument()
  })
})
