import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router"
import { render, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CANCELLED_MESSAGE } from "@/features/premium/lib/checkout"
import { eventDetailSearchSchema } from "@/features/premium/lib/premiumSearch"

import { useCancelledPaymentNotice } from "./useCancelledPaymentNotice"

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock("sonner", () => ({ toast }))

function Root() {
  useCancelledPaymentNotice()
  return <Outlet />
}

async function visit(url: string) {
  const root = createRootRoute({ component: Root })
  const event = createRoute({
    getParentRoute: () => root,
    path: "/akce/$eventId",
    validateSearch: eventDetailSearchSchema,
  })
  const plans = createRoute({ getParentRoute: () => root, path: "/tarify" })
  const profile = createRoute({ getParentRoute: () => root, path: "/profil" })
  const partners = createRoute({ getParentRoute: () => root, path: "/partaci" })
  const router = createRouter({
    routeTree: root.addChildren([event, plans, profile, partners]),
    history: createMemoryHistory({ initialEntries: [url] }),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {
  toast.mockReset()
})

describe("returning from Stripe without paying", () => {
  it.each([
    "/tarify",
    "/profil",
    "/partaci",
    "/akce/e1",
    "/akce/e1?topovat=1",
    "/akce/e1?propagovat=1",
  ])("keeps %s and removes just the notice, without adding history", async (path) => {
    const router = await visit(path + (path.includes("?") ? "&" : "?") + "platba=zrusena")
    await waitFor(() => expect(router.state.location.href).toBe(path))
    expect(router.history.length).toBe(1)
    expect(toast).toHaveBeenCalledTimes(1)
    const doesReopenDialog = path.includes("topovat=1") || path.includes("propagovat=1")
    expect(toast).toHaveBeenCalledWith(CANCELLED_MESSAGE, {
      id: "payment-cancelled",
      position: doesReopenDialog ? "top-center" : "bottom-right",
    })
  })
  it("does not mistake an id for a cancellation", async () => {
    const router = await visit("/tarify?platba=p1")
    expect(toast).not.toHaveBeenCalled()
    expect(router.state.location.href).toBe("/tarify?platba=p1")
  })
})
