import { MapPin, Star, UserCheck, Users } from "lucide-react"

import { BandFact } from "@/components/PageBand/BandFact"
import { formatAverage } from "@/lib/ratingSummary"

import type { GroupDetail } from "@/features/groups/api/groupSchemas"
import { memberCountLabel } from "@/features/groups/lib/formatGroup"

/**
 * The group's facts in its band, on the page and in the management: how many are in, where, and how
 * participants rate it. The one place on the page for them.
 */
export function GroupBandFacts({
  group,
  memberCount = group.memberCount,
  isManagedByViewer = false,
}: {
  group: GroupDetail
  /** The management counts its loaded list instead. */
  memberCount?: number
  isManagedByViewer?: boolean
}) {
  const { rating } = group
  const hasRatings = rating !== undefined && rating.average !== null && rating.count > 0
  return (
    <ul className="flex max-w-3xl flex-wrap gap-x-5 gap-y-2.5 type-card-heading text-on-hero">
      <BandFact icon={Users}>{memberCountLabel(memberCount)}</BandFact>
      <BandFact
        icon={MapPin}
        label="Lokalita"
      >
        {group.locality.name}
      </BandFact>
      {rating ? (
        <BandFact
          icon={Star}
          label={hasRatings ? "Průměrné hodnocení" : undefined}
          isIconFilled={hasRatings}
        >
          {hasRatings
            ? `${formatAverage(rating.average!)} (${rating.count} hodnocení)`
            : "Zatím bez hodnocení"}
        </BandFact>
      ) : null}
      {isManagedByViewer ? <BandFact icon={UserCheck}>Spravuješ ty</BandFact> : null}
    </ul>
  )
}
