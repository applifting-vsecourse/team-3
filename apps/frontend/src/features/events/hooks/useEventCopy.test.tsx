import type { ReactNode } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { api, HTTPError } from "@/lib/api-client"
import type * as ApiClient from "@/lib/api-client"

import { PHOTO_FAILED, useEventCopy } from "@/features/events/hooks/useEventCopy"
import { COPY_REFUSED } from "@/features/events/lib/eventCopy"
import { anEventDetail } from "@/features/events/test/anEvent"

vi.mock("@/lib/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  api: { get: vi.fn() },
}))
const get = vi.mocked(api.get)

const httpError = (status: number) =>
  new HTTPError(
    new Response(null, { status }),
    new Request("http://localhost:4050/api/events/e1"),
    {} as never,
  )

/** GET events/e1 answers `event` (or fails with `eventError`), GET images/… `photo`. */
function answer({
  event = anEventDetail({ canManage: true, imageKey: "k1.webp" }),
  eventError,
  photo = () => Promise.resolve(new Blob(["x"], { type: "" })),
}: {
  event?: unknown
  eventError?: Error
  photo?: () => Promise<Blob>
} = {}) {
  get.mockImplementation(((path: string) =>
    path.startsWith("images/")
      ? { blob: photo }
      : {
          json: () =>
            eventError
              ? Promise.reject(eventError)
              : Promise.resolve(JSON.parse(JSON.stringify(event))),
        }) as never)
}

const renderCopy = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 0 } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return renderHook(() => useEventCopy("e1", "u1", null), { wrapper })
}

afterEach(() => vi.clearAllMocks())

// PO-11 (#534), review #539: the copied photo goes to the copy only while the form keeps it
describe("useEventCopy › imageFor", () => {
  it("keep: the old event's photo as a file, typed by its key when served without a type", async () => {
    answer()
    const { result } = renderCopy()
    await waitFor(() => expect(result.current.values).toBeDefined())
    expect(result.current.imageSrc).toMatch(/\/images\/k1\.webp$/)

    const { file, error } = await result.current.imageFor({ kind: "keep" })

    expect(error).toBeNull()
    expect(file).toBeInstanceOf(File)
    expect(file?.type).toBe("image/webp")
    expect(file?.name).toBe("foto.webp")
  })

  it("remove: no photo, and nothing downloaded for it", async () => {
    answer()
    const { result } = renderCopy()
    await waitFor(() => expect(result.current.values).toBeDefined())

    expect(await result.current.imageFor({ kind: "remove" })).toEqual({ file: null, error: null })
  })

  it("set: the newly picked file", async () => {
    answer()
    const { result } = renderCopy()
    await waitFor(() => expect(result.current.values).toBeDefined())
    const picked = new File(["y"], "nova.png", { type: "image/png" })

    expect(await result.current.imageFor({ kind: "set", file: picked })).toEqual({
      file: picked,
      error: null,
    })
  })

  it("a failed download: no photo and why, the event is created anyway", async () => {
    answer({ photo: () => Promise.reject(new Error("500")) })
    const { result } = renderCopy()
    await waitFor(() => expect(result.current.values).toBeDefined())

    expect(await result.current.imageFor({ kind: "keep" })).toEqual({
      file: null,
      error: PHOTO_FAILED,
    })
  })
})

describe("useEventCopy › note", () => {
  it.each([401, 403, 404])(
    "the API's %i for the event is a refusal, not a failure",
    async (status) => {
      answer({ eventError: httpError(status) })
      const { result } = renderCopy()

      await waitFor(() => expect(result.current.note).toBe(COPY_REFUSED))
      expect(result.current.values).toBeUndefined()
    },
  )
})

describe("useEventCopy › pastPeople (QA-A062)", () => {
  const people = [
    { id: "u1", nickname: "ja", fullName: null },
    { id: "u2", nickname: "jana", fullName: null },
    { id: "u3", nickname: "petr", fullName: null },
  ]

  it("an event that is over: who went, without the one copying it", async () => {
    answer({
      event: anEventDetail({
        canManage: true,
        imageKey: null,
        startsAt: new Date("2020-01-01T17:00:00Z"),
        endsAt: null,
        participants: people,
      }),
    })
    const { result } = renderCopy()

    await waitFor(() => expect(result.current.values).toBeDefined())
    expect(result.current.pastPeople).toBe(2)
  })

  it("a cancelled event, though its time is over: it never took place, nobody to tell", async () => {
    answer({
      event: anEventDetail({
        canManage: true,
        imageKey: null,
        startsAt: new Date("2020-01-01T17:00:00Z"),
        endsAt: null,
        participants: people,
        status: "cancelled",
        cancelReason: "Prší",
      }),
    })
    const { result } = renderCopy()

    await waitFor(() => expect(result.current.values).toBeDefined())
    expect(result.current.pastPeople).toBe(0)
  })

  it("its people already heard of a next event: no second time (review #735)", async () => {
    answer({
      event: anEventDetail({
        canManage: true,
        imageKey: null,
        startsAt: new Date("2020-01-01T17:00:00Z"),
        endsAt: null,
        participants: people,
        hasNotifiedPast: true,
      }),
    })
    const { result } = renderCopy()

    await waitFor(() => expect(result.current.values).toBeDefined())
    expect(result.current.pastPeople).toBe(0)
  })

  it("an event still ahead: nobody to tell", async () => {
    answer({
      event: anEventDetail({
        canManage: true,
        imageKey: null,
        startsAt: new Date("2099-01-01T17:00:00Z"),
        endsAt: null,
        participants: people,
      }),
    })
    const { result } = renderCopy()

    await waitFor(() => expect(result.current.values).toBeDefined())
    expect(result.current.pastPeople).toBe(0)
  })
})
