import { useId } from "react"

import { ActivityTag } from "@/components/ActivityTag/ActivityTag"
import { cn } from "@/lib/utils"

import type { PublicProfile } from "@/features/users/api/publicProfile"
import { shownInterests } from "@/features/users/lib/friendRequest"

/** „Oba vás baví“: a few tags and „a další 4“; nothing when nothing is shared. */
export function SharedInterests({
  interests,
  className,
}: {
  interests: PublicProfile["interests"]
  className?: string
}) {
  const titleId = useId()
  const { shown, moreCount } = shownInterests(interests)
  if (!shown.length) return null
  return (
    <div className={cn("flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-3", className)}>
      <h3
        id={titleId}
        className="shrink-0 text-sm font-semibold"
      >
        Oba vás baví
      </h3>
      <ul
        aria-labelledby={titleId}
        className="flex flex-wrap items-center gap-2"
      >
        {shown.map((interest) => (
          <li key={interest.id}>
            <ActivityTag
              name={interest.name}
              className="border border-tile-border"
            />
          </li>
        ))}
        {moreCount ? <li className="text-sm text-muted-foreground">a další {moreCount}</li> : null}
      </ul>
    </div>
  )
}
