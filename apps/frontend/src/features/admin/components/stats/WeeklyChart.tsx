import { type AdminStats } from "@/features/admin/api/statsApi"
import { weekLabel } from "@/features/admin/lib/stats"

/**
 * „Nové akce po týdnech“: a bar per week, the number above the current one (Figma S-03). For a
 * screen reader a list of the weeks with their counts.
 */
export function WeeklyChart({ weeks }: { weeks: AdminStats["weekly"] }) {
  const max = Math.max(1, ...weeks.map((week) => week.count))
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-sm font-semibold">Nové akce po týdnech</h3>
      <ol className="flex h-56 items-end gap-2 md:gap-3">
        {weeks.map((week, index) => {
          const isLast = index === weeks.length - 1
          return (
            <li
              key={week.weekStart.toISOString()}
              className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"
            >
              <span className="sr-only">
                Týden od {weekLabel(week.weekStart)}: {week.count}
              </span>
              {isLast ? (
                <span
                  aria-hidden
                  className="text-caption font-semibold"
                >
                  {week.count}
                </span>
              ) : null}
              <span
                aria-hidden
                className="w-full rounded-t-sm bg-capacity-fill"
                style={{ height: `${(week.count / max) * 100}%` }}
              />
              <span
                aria-hidden
                className="text-caption whitespace-nowrap text-muted-foreground"
              >
                {weekLabel(week.weekStart)}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
