import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"

import { activityTreeQueryOptions, localitiesQueryOptions } from "@/lib/catalog/catalogQueryOptions"
import type { ActivityCategory } from "@/lib/catalog/catalogSchemas"
import { defaultLocalityQueryOptions } from "@/lib/catalog/defaultLocality"

import { resolveActivities } from "@/features/onboarding/lib/activityScenes"
import type { OnboardingFlow } from "@/features/onboarding/lib/onboardingFlow"

const EMPTY_CATEGORIES: ActivityCategory[] = []

/** The places and activities to pick from, and what `flow` holds of them. */
export function useOnboardingCatalog(viewerId: string, flow: OnboardingFlow) {
  const localities = useQuery(localitiesQueryOptions())
  const estimate = useQuery(defaultLocalityQueryOptions(viewerId))
  const activities = useQuery(activityTreeQueryOptions())
  const categories = activities.data ?? EMPTY_CATEGORIES
  const activeCategory = categories.find(({ id }) => id === flow.categoryId)
  const picked = useMemo(
    () => resolveActivities(categories, flow.interestIds),
    [categories, flow.interestIds],
  )
  return { localities, estimate, activities, categories, activeCategory, picked }
}
