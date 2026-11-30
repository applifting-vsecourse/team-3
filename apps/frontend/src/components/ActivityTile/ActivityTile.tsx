import type { ComponentType, SVGProps } from "react"
import { Camera } from "lucide-react"

import { cn } from "@/lib/utils"

import BallIcon from "./icons/ball.svg?react"
import DiceIcon from "./icons/dice.svg?react"
import MessageIcon from "./icons/message.svg?react"
import MountainIcon from "./icons/mountain.svg?react"
import MusicIcon from "./icons/music.svg?react"
import RacketIcon from "./icons/racket.svg?react"
import RouteIcon from "./icons/route.svg?react"
import UsersIcon from "./icons/users.svg?react"

// Keys are ActivityCategory.icon from the catalog (B-002); the drawings are
// the Figma component „Activity tile“, one variant per category. Stroke is
// currentColor so the colour comes from the token, not the file.
const ICONS: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  ball: BallIcon,
  racket: RacketIcon,
  route: RouteIcon,
  mountain: MountainIcon,
  dice: DiceIcon,
  message: MessageIcon,
  music: MusicIcon,
  users: UsersIcon,
  // an activity's own, where the category's would mislead (ACTIVITY_ICONS)
  camera: CameraIcon,
}

/** lucide's camera drawn as the Figma icons are: 28 px, stroke 1.8 at 28 (1.5 at lucide's 24). */
function CameraIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Camera
      size={28}
      strokeWidth={1.5}
      {...props}
    />
  )
}

/**
 * Activities whose category icon doesn't fit them: Fotografie is in „Tvoření a hudba“ and got
 * its note (#529). Keyed by the activity's slug; the value is a key of ICONS.
 */
const ACTIVITY_ICONS: Record<string, string> = {
  fotografie: "camera",
}

type IconActivity = { slug: string; category: { icon: string } }

/** The icon of an activity: its own if it has one, else its category's. */
export function activityIcon(activity: IconActivity): string {
  return ACTIVITY_ICONS[activity.slug] ?? activity.category.icon
}

type ActivityTileProps = {
  className?: string
  /** A smaller tile needs a smaller icon, e.g. `size-5` in a 32 px tile; 28 px by default. */
  iconClassName?: string
} & (
  | {
      /** Icon name of a category (the category filter, onboarding). */
      icon: string
      activity?: never
    }
  | {
      /** An activity's tile: its own icon where it has one (`activityIcon`), else its category's. */
      activity: IconActivity
      icon?: never
    }
)

/**
 * Category icon in place of an event photo (Figma: Activity tile): `secondary` with its
 * `tile-border` — the fill alone is 1.2:1 against the card (DESIGN.md › Colour).
 */
export function ActivityTile({ icon, activity, className, iconClassName }: ActivityTileProps) {
  return (
    <div
      aria-hidden
      className={cn(
        "flex size-16 shrink-0 items-center justify-center rounded-lg border border-tile-border bg-secondary text-secondary-foreground",
        className,
      )}
    >
      <CategoryIcon
        icon={activity ? activityIcon(activity) : icon}
        className={iconClassName}
      />
    </div>
  )
}

/** The category's icon alone (the activity line on a card, #348), and inside the tile. Decoration. */
export function CategoryIcon({ icon, className }: { icon: string; className?: string }) {
  const Icon = ICONS[icon]
  return Icon ? (
    <Icon
      aria-hidden
      className={className}
    />
  ) : null
}
