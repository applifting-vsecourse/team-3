import { counted, EVENTS, MONTH_NAMES } from "@/features/recap/lib/recapCopy"

const INITIALS = ["L", "Ú", "B", "D", "K", "Č", "Č", "S", "Z", "Ř", "L", "P"]
/** The year month by month: how many events in each, the busiest one lime. */
export function RecapYearChart({ byMonth }: { byMonth: readonly number[] }) {
  const most = Math.max(1, ...byMonth)
  return (
    <ol className="flex h-56 w-full items-end gap-1.5">
      {byMonth.map((count, month) => (
        <li
          key={MONTH_NAMES[month]}
          className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-xs font-semibold"
        >
          <span className="sr-only">{`${MONTH_NAMES[month]}: ${counted(count, EVENTS)}`}</span>
          <span aria-hidden>{count > 0 ? count : ""}</span>
          <span
            aria-hidden
            className={
              count === most ? "w-full rounded-sm bg-primary" : "w-full rounded-sm bg-tile-on-hero"
            }
            style={{ height: `${Math.max(2, (count / most) * 75)}%` }}
          />
          <span
            aria-hidden
            className="text-on-hero-muted"
          >
            {INITIALS[month]}
          </span>
        </li>
      ))}
    </ol>
  )
}
