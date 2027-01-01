import type { RecapTip } from "@/features/recap/api/recapSchemas"
import { tipDayParts } from "@/features/recap/lib/recapCopy"

/** The day of the event as large as a photo; its line under the title says it in words. */
export function RecapDayPoster({ tip }: { tip: RecapTip }) {
  const { weekday, day, month } = tipDayParts(tip)
  return (
    <p
      aria-hidden
      className="flex w-full flex-1 flex-col justify-center gap-4 rounded-2xl bg-primary p-6 text-primary-foreground"
    >
      <span className="type-story-title">{weekday}</span>
      <span className="type-story-number">{day}</span>
      <span className="type-story-title">{month}</span>
    </p>
  )
}
