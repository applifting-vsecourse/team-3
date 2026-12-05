import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { ActivityTile } from "@/components/ActivityTile/ActivityTile"

type BandActivityProps = {
  activity: { slug: string; name: string; category: { name: string; icon: string } }
  /** The list of the same kind to open (#372); without it the activity is only shown. */
  listOf?: "events" | "groups"
}

/** The activity above a detail's title, on the band (Figma A-05d, A-08d › Aktivita). */
export function BandActivity({ activity, listOf }: BandActivityProps) {
  const content = (
    <>
      <ActivityTile
        activity={activity}
        className="size-11 border-on-hero-muted bg-transparent text-on-hero"
      />
      <span className="flex flex-col gap-0.5 text-sm">
        <span className="font-semibold text-on-hero">{activity.name}</span>
        <span className="text-on-hero-muted">{activity.category.name}</span>
      </span>
    </>
  )
  if (!listOf) return <div className="flex items-center gap-3">{content}</div>
  // one link, not two: the whole tile is a 44 px target (DESIGN › Accessibility); the
  // locality is the list's default one
  return (
    <Link
      to={listOf === "events" ? ROUTES.events : ROUTES.groups}
      search={{ aktivita: activity.slug }}
      className="flex w-fit items-center gap-3 rounded-lg underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-on-hero"
    >
      {content}
    </Link>
  )
}
