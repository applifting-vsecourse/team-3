import { cn } from "@/lib/utils"

import { counted, EVENTS, MONTH_NAMES } from "@/features/recap/lib/recapCopy"

const INITIALS = ["L", "Ú", "B", "D", "K", "Č", "Č", "S", "Z", "Ř", "L", "P"]

/** The year month by month: how many events in each, the busiest ones dark. */
export function RecapYearChart({ byMonth }: { byMonth: readonly number[] }) {
  const most = Math.max(1, ...byMonth)
  return (
    <ol
      aria-label="Počet proběhlých akcí s tvojí potvrzenou účastí za měsíc"
      className="flex h-[clamp(11rem,48dvh,26rem)] w-full items-end gap-1.5 low-wide:h-[60dvh]"
    >
      {byMonth.map((count, month) => (
        <li
          key={MONTH_NAMES[month]}
          className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-sm font-semibold"
        >
          <span className="sr-only">{`${MONTH_NAMES[month]}: ${counted(count, EVENTS)}`}</span>
          <span aria-hidden>{count > 0 ? count : ""}</span>
          <span
            aria-hidden
            className={cn(
              "w-full origin-bottom rounded-md motion-safe:duration-500 motion-safe:animate-in motion-safe:fill-mode-both motion-safe:zoom-in-50",
              count === most ? "bg-hero" : "bg-tile-border",
            )}
            style={{
              animationDelay: `${month * 28}ms`,
              height: `${Math.max(1, (count / most) * 82)}%`,
            }}
          />
          <span aria-hidden>{INITIALS[month]}</span>
        </li>
      ))}
    </ol>
  )
}
