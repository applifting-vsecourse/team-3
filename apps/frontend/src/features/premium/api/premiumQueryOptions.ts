import { queryOptions } from "@tanstack/react-query"

import { api } from "@/lib/api-client"

import {
  placementsSchema,
  plansSchema,
  premiumStatusSchema,
  promotionStateSchema,
  toppingStateSchema,
} from "./premiumSchemas"

// private data: keyed by its owner, so nobody else gets it from the cache
export const premiumKeys = {
  all: () => ["premium"] as const,
  plans: () => [...premiumKeys.all(), "plans"] as const,
  status: (viewerId: string) => [...premiumKeys.all(), "status", viewerId] as const,
  placements: (viewerId: string) => [...premiumKeys.all(), "placements", viewerId] as const,
  topping: (eventId: string, viewerId: string) =>
    [...premiumKeys.all(), "topping", eventId, viewerId] as const,
  promotion: (eventId: string, viewerId: string) =>
    [...premiumKeys.all(), "promotion", eventId, viewerId] as const,
}

/** GET /api/plans: the prices and what Plus holds (#354). */
export const plansQueryOptions = () =>
  queryOptions({
    queryKey: premiumKeys.plans(),
    queryFn: async () => plansSchema.parse(await api.get("plans").json()),
    staleTime: 60 * 60 * 1000,
  })

/** GET /api/premium/me: my plan, the toppings left and when they refill. */
export const premiumStatusQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: premiumKeys.status(viewerId),
    queryFn: async () => premiumStatusSchema.parse(await api.get("premium/me").json()),
  })

/** GET /api/premium/me/placements: what I have topped and promoted, and what is over. */
export const placementsQueryOptions = (viewerId: string) =>
  queryOptions({
    queryKey: premiumKeys.placements(viewerId),
    queryFn: async () => placementsSchema.parse(await api.get("premium/me/placements").json()),
  })

/** GET /api/events/:id/topping: whether the organizer can top it now and with what (#69). */
export const toppingStateQueryOptions = (eventId: string, viewerId: string) =>
  queryOptions({
    queryKey: premiumKeys.topping(eventId, viewerId),
    queryFn: async () =>
      toppingStateSchema.parse(
        await api.get(`events/${encodeURIComponent(eventId)}/topping`).json(),
      ),
  })

/** GET /api/events/:id/promotion: whether the organizer can promote it now and with what (#104). */
export const promotionStateQueryOptions = (eventId: string, viewerId: string) =>
  queryOptions({
    queryKey: premiumKeys.promotion(eventId, viewerId),
    queryFn: async () =>
      promotionStateSchema.parse(
        await api.get(`events/${encodeURIComponent(eventId)}/promotion`).json(),
      ),
  })
