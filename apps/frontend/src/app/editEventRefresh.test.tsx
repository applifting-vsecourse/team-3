import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { router } from "@/app/router"
import { authKeys } from "@/lib/auth-keys"

import { authClient } from "@/features/auth/lib/auth-client"
import { anEventDetail } from "@/features/events/test/anEvent"

vi.mock("@/features/auth/lib/auth-client", () => ({ authClient: { getSession: vi.fn() } }))
// the form has its own tests: here only whether it stays on the page
vi.mock("@/features/events/components/EventForm/EventForm", () => ({
  EventForm: () => <p>Formulář akce</p>,
}))
vi.mock("@/hooks/useCatalog", () => ({
  useCatalog: () => ({ catalog: { activities: [], localities: [] }, queries: [] }),
}))
const detail = vi.hoisted(() => ({ current: {} }))
vi.mock("@/features/events/hooks/useEventDetail", () => ({
  useEventDetail: () => detail.current,
}))

const organizer = {
  id: "u1",
  email: "user@example.com",
  name: "Jana Nováková",
  nickname: "Jana N.",
  emailVerified: true,
  ageConfirmedAt: "2026-01-01T00:00:00.000Z",
  onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
}

async function renderEdit() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  queryClient.setQueryData(authKeys.session(), { user: organizer })
  vi.mocked(authClient.getSession).mockResolvedValue({
    data: { user: organizer, session: {} },
    error: null,
  })
  vi.stubGlobal("fetch", () => Promise.resolve(new Response("[]")))
  const app = createRouter({
    ...router.options,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: ["/akce/e1/upravit"] }),
  })
  await app.load()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={app} />
    </QueryClientProvider>,
  )
}

const event = anEventDetail({ canEdit: true, startsAt: new Date(Date.now() + 5 * 86_400_000) })

describe("Upravit akci when a refresh in the background fails (QA-A102)", () => {
  it("keeps the form, and what is typed in it, with the failure above it", async () => {
    detail.current = { event, isPending: false, isNotFound: false, error: new Error("500") }
    await renderEdit()

    expect(await screen.findByText("Formulář akce")).toBeInTheDocument()
    expect(screen.getByText("Akci se nepodařilo znovu načíst")).toBeInTheDocument()
    expect(screen.queryByText("Akci se nepodařilo načíst")).toBeNull()
  })

  it("without the event at all: the failure instead of the form", async () => {
    detail.current = { event: undefined, isPending: false, isNotFound: false, error: new Error() }
    await renderEdit()

    expect(await screen.findByText("Akci se nepodařilo načíst")).toBeInTheDocument()
    expect(screen.queryByText("Formulář akce")).toBeNull()
  })
})
