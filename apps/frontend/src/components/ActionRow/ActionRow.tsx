import type { ReactNode } from "react"
import { ChevronRight, type LucideIcon } from "lucide-react"

/**
 * A secondary action as a row (N39, Figma D-07d, A-05od: „Napsat členům ›“, „Zopakovat akci ›“):
 * a ghost `Button` with this class, `ActionRowContent` inside. No outline around each one —
 * fewer lines, the primary button keeps the only fill.
 */
export const ACTION_ROW_CLASS =
  "h-12 w-full justify-start gap-3 rounded-lg px-2 text-base font-normal"

/** The row's icon, its label and the arrow (or what `trailing` puts there, null for none). */
export function ActionRowContent({
  icon: Icon,
  children,
  trailing,
}: {
  icon: LucideIcon
  children: ReactNode
  trailing?: ReactNode
}) {
  return (
    <>
      <Icon
        aria-hidden
        className="size-5"
      />
      <span className="flex-1 text-left">{children}</span>
      {trailing !== undefined ? (
        trailing
      ) : (
        <ChevronRight
          aria-hidden
          className="size-4"
        />
      )}
    </>
  )
}
