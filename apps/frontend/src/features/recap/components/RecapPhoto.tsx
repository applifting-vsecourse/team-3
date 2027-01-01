import { useState } from "react"

import { activityPhoto } from "@/assets/activity-photos"
import { ActivityTile } from "@/components/ActivityTile/ActivityTile"
import { cn } from "@/lib/utils"

import type { RecapActivity } from "@/features/recap/api/recapSchemas"

type RecapPhotoProps = {
  activity: Pick<RecapActivity, "slug" | "category">
  /** How wide it is on the screen, for the browser to pick the file. */
  sizes: string
  /** A large one on the dark ground: its icon stays dark too, a light block would cut the card. */
  isOnHero?: boolean
  className?: string
}

/** The activity's own photo; without one, or when it fails to load, its icon in the same place. */
export function RecapPhoto({ activity, sizes, isOnHero = false, className }: RecapPhotoProps) {
  // whose it was: the next activity in the same place still gets its chance
  const [failedSlug, setFailedSlug] = useState<string>()
  const photo = failedSlug === activity.slug ? undefined : activityPhoto(activity.slug)
  return photo ? (
    <img
      onError={() => setFailedSlug(activity.slug)}
      src={photo.src}
      srcSet={photo.srcSet}
      sizes={sizes}
      alt=""
      className={cn("size-full object-cover contrast-110 saturate-86", className)}
    />
  ) : (
    <ActivityTile
      activity={activity}
      className={cn(
        "size-full rounded-none border-0",
        isOnHero && "bg-hero-pattern text-tile-on-hero",
        className,
      )}
      iconClassName="size-1/3"
    />
  )
}
