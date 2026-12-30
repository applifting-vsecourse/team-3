import { type AdminStats } from "@/features/admin/api/statsApi"

/** „Nejčastější aktivity“, „Kde se pořádá“: name, a bar against the largest, the count. */
export function StatsRanking({
  title,
  rows,
  empty,
}: {
  title: string
  rows: AdminStats["activities"]
  empty: string
}) {
  const max = Math.max(1, ...rows.map((row) => row.count))
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {rows.map((row) => (
            <li
              key={row.name}
              className="grid grid-cols-[minmax(0,7rem)_1fr_2.5rem] items-center gap-3 text-sm"
            >
              <span className="truncate">{row.name}</span>
              <span
                aria-hidden
                className="h-2 overflow-hidden rounded-full bg-capacity-track"
              >
                <span
                  className="block h-full rounded-full bg-capacity-fill"
                  style={{ width: `${(row.count / max) * 100}%` }}
                />
              </span>
              <span className="text-right font-semibold tabular-nums">
                <span className="sr-only">: </span>
                {row.count}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
