import type { Activity, ActivityCategory } from "@/lib/catalog/catalogSchemas"
import { cn } from "@/lib/utils"

import { OnboardingCard } from "@/features/onboarding/components/OnboardingCard"

/** Activities as the sign-up's photo cards; with the picks full only the picked ones stay live. */
export function ActivityCards({
  choices,
  pickedIds,
  isDisabled,
  isFull,
  onToggle,
}: {
  choices: { activity: Activity; category: ActivityCategory }[]
  pickedIds: string[]
  isDisabled: boolean
  /** As many picked as there may be. */
  isFull: boolean
  onToggle: (activity: Activity) => void
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 p-1 md:grid-cols-4">
      {choices.map(({ activity, category }, index) => {
        const isPicked = pickedIds.includes(activity.id)
        const isOut = isFull && !isPicked
        return (
          <li
            key={activity.id}
            className={cn("grid", isOut && "opacity-50")}
          >
            <OnboardingCard
              name={activity.name}
              photoSlug={activity.slug}
              icon={category.icon}
              kind="activity"
              isSelected={isPicked}
              isProfileActivity
              isDisabled={isDisabled || isOut}
              order={index}
              onSelect={() => onToggle(activity)}
            />
          </li>
        )
      })}
    </ul>
  )
}
