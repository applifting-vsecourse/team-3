import type { ActivityCategory } from "@/lib/catalog/catalogSchemas"

import { OnboardingCard } from "@/features/onboarding/components/OnboardingCard"
import { coverForCategory } from "@/features/onboarding/lib/activityScenes"

/** The categories as the sign-up's photo cards, each with how many of its activities are picked. */
export function CategoryCards({
  categories,
  pickedIds,
  onOpen,
}: {
  categories: ActivityCategory[]
  pickedIds: string[]
  onOpen: (id: string) => void
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 p-1 md:grid-cols-4">
      {categories.map((category, index) => {
        const count = category.activities.filter(({ id }) => pickedIds.includes(id)).length
        return (
          <li
            key={category.id}
            className="grid"
          >
            <OnboardingCard
              name={count > 0 ? `${category.name} · ${count}` : category.name}
              photoSlug={coverForCategory(category)}
              icon={category.icon}
              kind="category"
              isSelected={false}
              isLink
              order={index}
              onSelect={() => onOpen(category.id)}
            />
          </li>
        )
      })}
    </ul>
  )
}
