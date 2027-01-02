import { CardTag } from "@/components/CardTag/CardTag"
import { placementEndDay } from "@/lib/placementDates"

type PlacementTagsProps = {
  promotedUntil?: Date | null
  recommendedUntil?: Date | null
}

/**
 * Until when the organizer's own event is promoted and topped (Pořádám): one under the other, as
 * each was paid for on its own. Anyone else gets the single label without a date.
 */
export function PlacementTags({ promotedUntil, recommendedUntil }: PlacementTagsProps) {
  return (
    <div
      data-slot="placement-tags"
      className="flex flex-col items-start gap-1"
    >
      {recommendedUntil ? (
        <CardTag
          kind="recommended"
          label={`Promováno do ${placementEndDay(recommendedUntil)}`}
        />
      ) : null}
      {promotedUntil ? (
        <CardTag
          kind="promoted"
          label={`Topováno do ${placementEndDay(promotedUntil)}`}
        />
      ) : null}
    </div>
  )
}
