import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/** One fact under a detail's title, on the band: an icon and its words. Use inside a `<ul>`. */
export function BandFact({
  icon: Icon,
  label,
  isIconFilled = false,
  children,
}: {
  icon: LucideIcon
  /** What the icon says, for a screen reader; none where the words say it themselves. */
  label?: string
  isIconFilled?: boolean
  children: ReactNode
}) {
  return (
    <li className="flex items-center gap-2">
      <Icon
        aria-hidden
        className={cn("size-5 shrink-0", isIconFilled && "fill-current")}
      />
      {label ? <span className="sr-only">{label}: </span> : null}
      <span>{children}</span>
    </li>
  )
}
