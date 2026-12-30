import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type * as ApiClient from "@/lib/api-client"
import { renderWithRouter } from "@/test/renderWithRouter"

import { adminKeys } from "@/features/admin/api/adminApi"
import { anEventDetail } from "@/features/events/test/anEvent"

import { EventModeration } from "./EventModeration"

const { post, toast } = vi.hoisted(() => ({
  post: vi.fn(),
  toast: { error: vi.fn(), success: vi.fn() },
}))
vi.mock("sonner", () => ({ toast }))
vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { post },
}))

const hidden = anEventDetail({ status: "hidden", canModerate: true, canManage: false })

/** Clicks „Obnovit“ and takes the component away before the API answers. */
const restoreAndLeave = async () => {
  const answer = Promise.withResolvers<void>()
  post.mockReturnValue(answer.promise)
  const queryClient = new QueryClient()
  const invalidate = vi.spyOn(queryClient, "invalidateQueries")
  const { unmount } = await renderWithRouter(
    <QueryClientProvider client={queryClient}>
      <EventModeration
        event={hidden}
        viewerId="admin"
      />
    </QueryClientProvider>,
  )
  await userEvent.click(screen.getByRole("button", { name: "Obnovit" }))
  unmount()
  return { answer, invalidate }
}

describe("EventModeration", () => {
  beforeEach(() => vi.clearAllMocks())

  it("„Obnovit“ says so and refreshes Správa even when the detail is gone meanwhile", async () => {
    const { answer, invalidate } = await restoreAndLeave()
    act(() => answer.resolve())

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Akce je zase zveřejněná."))
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.all() }))
  })

  it("so does a refusal", async () => {
    const { answer, invalidate } = await restoreAndLeave()
    act(() => answer.reject(new Error("Akce už je zveřejněná.")))

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Akce už je zveřejněná."))
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: adminKeys.all() }))
  })
})
