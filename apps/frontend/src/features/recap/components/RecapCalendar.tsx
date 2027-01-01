import { cn } from "@/lib/utils"

import { daysSentence } from "@/features/recap/lib/recapCopy"

const WEEKDAYS = ["po", "út", "st", "čt", "pá", "so", "ne"]

/** The month as a calendar with the days I was somewhere filled in. */
export function RecapCalendar({ period, days }: { period: string; days: readonly number[] }) {
  const [year = 0, month = 1] = period.split("-").map(Number)
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate()
  // Sunday is 0 in JavaScript, the week here starts on Monday
  const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7
  return (
    <div
      role="img"
      aria-label={daysSentence(period, days)}
      className="grid w-full grid-cols-7 justify-items-center gap-y-0.5 text-sm"
    >
      {WEEKDAYS.map((day) => (
        <span
          key={day}
          className="text-xs font-semibold text-muted-foreground"
        >
          {day}
        </span>
      ))}
      {Array.from({ length }, (_, index) => index + 1).map((day) => (
        <span
          key={day}
          style={day === 1 ? { gridColumnStart: offset + 1 } : undefined}
          className={cn(
            "flex size-[clamp(1.375rem,4dvh,2.25rem)] items-center justify-center rounded-full tabular-nums low-wide:size-6",
            days.includes(day) ? "bg-hero font-bold text-on-hero" : "text-muted-foreground",
          )}
        >
          {day}
        </span>
      ))}
    </div>
  )
}
