import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router"
import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { router } from "@/app/router"
import { authKeys } from "@/lib/auth-keys"

import { authClient } from "@/features/auth/lib/auth-client"
import { anEventDetail } from "@/features/events/test/anEvent"

// QA-A038, QA-A492: the pages ask before leaving with unsaved changes, also after a failed
// save, never after a successful one. The forms have their own tests: here only what they tell.
vi.mock("@/features/auth/lib/auth-client", () => ({ authClient: { getSession: vi.fn() } }))
const { formStub } = vi.hoisted(() => ({
  formStub: ({
    onDirtyChange,
    onSubmit,
  }: {
    onDirtyChange?: (isDirty: boolean) => void
    onSubmit: (input: never, image: { kind: "keep" }) => unknown
  }) => (
    <>
      <button onClick={() => onDirtyChange?.(true)}>Psát</button>
      <button
        onClick={() =>
          void onSubmit({ activityId: "a", approvalMode: "open" } as never, { kind: "keep" })
        }
      >
        Uložit
      </button>
    </>
  ),
}))
vi.mock("@/features/events/components/form/EventForm", () => ({ EventForm: formStub }))
vi.mock("@/features/groups/components/form/GroupForm", () => ({ GroupForm: formStub }))
vi.mock("@/hooks/useCatalog", () => ({
  useCatalog: () => ({ catalog: { categories: [], localities: [] }, queries: [] }),
}))
const save = vi.hoisted(() => ({ isOk: false }))
vi.mock("@/features/events/hooks/useUpdateEvent", () => ({
  useUpdateEvent: () => ({
    isPending: false,
    error: null,
    mutate: (_input: unknown, options?: { onSuccess?: (result: unknown) => void }) => {
      if (save.isOk) options?.onSuccess?.({ imageError: null })
    },
  }),
}))
vi.mock("@/features/groups/hooks/useGroupMutations", async (original) => ({
  ...(await original<object>()),
  useCreateGroup: () => ({
    isPending: false,
    error: null,
    mutate: (_input: unknown, options?: { onSuccess?: (result: unknown) => void }) => {
      if (save.isOk) options?.onSuccess?.({ group: { id: "g1" }, imageError: null })
    },
  }),
}))
const event = anEventDetail({ canEdit: true, startsAt: new Date(Date.now() + 5 * 86_400_000) })
vi.mock("@/features/events/hooks/useEventDetail", () => ({
  useEventDetail: () => ({ event, isPending: false, isNotFound: false, error: undefined }),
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

async function open(url: string) {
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
    history: createMemoryHistory({ initialEntries: [url] }),
  })
  await app.load()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={app} />
    </QueryClientProvider>,
  )
  await screen.findByRole("button", { name: "Psát" })
  return app
}

const leave = (app: Awaited<ReturnType<typeof open>>) =>
  act(async () => {
    void app.navigate({ to: "/akce" })
    await Promise.resolve()
  })

afterEach(() => {
  save.isOk = false
  vi.unstubAllGlobals()
})

it.each([
  ["/akce/e1/upravit", ["Akce", event.title]],
  ["/skupiny/nova", ["Skupiny"]],
])("%s has the path to it above its title", async (url, path) => {
  await open(url)

  const nav = screen.getByRole("navigation", { name: "Drobečková navigace" })
  expect(
    within(nav)
      .getAllByRole("link")
      .map((link) => link.title || link.textContent),
  ).toEqual(path)
})

describe.each([
  ["Upravit akci", "/akce/e1/upravit"],
  ["Nová skupina", "/skupiny/nova"],
])("%s: leaving with unsaved changes (QA-A038)", (_page, url) => {
  it("asks first", async () => {
    const app = await open(url)
    await userEvent.click(screen.getByRole("button", { name: "Psát" }))

    await leave(app)

    expect(await screen.findByRole("dialog", { name: "Odejít bez uložení?" })).toBeInTheDocument()
    expect(app.state.location.pathname).toBe(url)
  })

  it("still asks after a save that failed (QA-A492)", async () => {
    const app = await open(url)
    await userEvent.click(screen.getByRole("button", { name: "Psát" }))
    await userEvent.click(screen.getByRole("button", { name: "Uložit" }))

    await leave(app)

    expect(await screen.findByRole("dialog", { name: "Odejít bez uložení?" })).toBeInTheDocument()
  })

  it("asks nothing once it is saved, and goes on to what was saved", async () => {
    save.isOk = true
    const app = await open(url)
    await userEvent.click(screen.getByRole("button", { name: "Psát" }))
    await userEvent.click(screen.getByRole("button", { name: "Uložit" }))

    await vi.waitFor(() => expect(app.state.location.pathname).not.toBe(url))
    expect(screen.queryByRole("dialog", { name: "Odejít bez uložení?" })).toBeNull()
  })
})
