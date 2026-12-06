import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Loader2 } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { SectionHeading } from "@/components/HomeSection/HomeSection"

import { adminStatsQueryOptions, type AdminStats } from "@/features/admin/api/statsApi"
import { actionLabel, historyTimeLabel, targetLink } from "@/features/admin/lib/history"
import {
  decisionsLine,
  newEventsLine,
  openReportsLine,
  percentOf,
  resolutionLabel,
  usersLine,
  weekChangeLabel,
  weekLabel,
} from "@/features/admin/lib/stats"

/**
 * „Statistiky“ (#353, Figma S-03 / S-03d): how HobbyHub lives and how fast the superadmin
 * decides. No divider lines (Popis obrazovky): the sections stand apart by spacing.
 */
export function StatsView({ viewerId }: { viewerId: string }) {
  const query = useQuery(adminStatsQueryOptions(viewerId))
  if (query.isPending) {
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Načítám statistiky…
      </p>
    )
  }
  if (query.isError) {
    return <p className="text-destructive">Statistiky se nepodařilo načíst. Zkus to znovu.</p>
  }
  const stats = query.data
  return (
    <div className="flex flex-col gap-12 md:gap-16">
      <Overview stats={stats} />
      <Organizing stats={stats} />
      <Decisions stats={stats} />
    </div>
  )
}

function Overview({ stats }: { stats: AdminStats }) {
  const now = new Date()
  return (
    <section aria-label="Přehled">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-5">
        <Figure
          label="Otevřená nahlášení"
          value={stats.openReports.count}
          note={openReportsLine(stats.openReports, now)}
        />
        <Figure
          label="Akce tento týden"
          value={stats.eventsThisWeek.count}
          note={weekChangeLabel(stats.eventsThisWeek)}
        />
        <Figure
          label="Nové akce za 7 dní"
          value={stats.newEvents.count}
          note={newEventsLine(stats.newEvents)}
        />
        <Figure
          label="Noví uživatelé za 7 dní"
          value={stats.newUsers.count}
          note={usersLine(stats.newUsers)}
        />
        <Figure
          label="Vyřízení nahlášení"
          value={resolutionLabel(stats.resolution.averageHours)}
          note="průměr za 30 dní · cíl do 2 dnů"
        />
      </dl>
    </section>
  )
}

/** A number with its label above and a line under it (Figma S-03). */
function Figure({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-sm font-semibold">{label}</dt>
      <dd className="type-title">{value}</dd>
      {note ? <dd className="text-sm text-muted-foreground">{note}</dd> : null}
    </div>
  )
}

function Organizing({ stats }: { stats: AdminStats }) {
  return (
    <section
      aria-labelledby="stats-organizing"
      className="flex flex-col gap-6"
    >
      <SectionHeading
        id="stats-organizing"
        before="Jak se "
        keyword="pořádá"
      />
      <div className="grid gap-10 lg:grid-cols-3 lg:gap-12">
        <WeeklyChart weeks={stats.weekly} />
        <Ranking
          title="Nejčastější aktivity (30 dní)"
          rows={stats.activities}
          empty="Za 30 dní nikdo nic nezaložil."
        />
        <Ranking
          title="Kde se pořádá (30 dní)"
          rows={stats.places}
          empty="Za 30 dní nikdo nic nezaložil."
        />
      </div>
    </section>
  )
}

/**
 * „Nové akce po týdnech“: a bar per week, the number above the current one (Figma S-03). For a
 * screen reader a list of the weeks with their counts.
 */
function WeeklyChart({ weeks }: { weeks: AdminStats["weekly"] }) {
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

/** „Nejčastější aktivity“, „Kde se pořádá“: name, a bar against the largest, the count. */
function Ranking({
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

function Decisions({ stats }: { stats: AdminStats }) {
  const { decisions, resolution, lastAction } = stats
  const reverted = percentOf(decisions.reverted, decisions.total)
  const withinGoal = percentOf(resolution.withinGoal, resolution.total)
  return (
    <section
      aria-labelledby="stats-decisions"
      className="flex flex-col gap-6"
    >
      <SectionHeading
        id="stats-decisions"
        before="Jak "
        keyword="rozhoduješ"
      />
      <dl className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-3">
        <Figure
          label="Zásahy za 30 dní"
          value={decisions.total}
          note={decisionsLine(decisions) || "žádný zásah"}
        />
        <Figure
          label="Vráceno"
          value={decisions.reverted}
          note={reverted === null ? null : `${reverted} % zásahů`}
        />
        <Figure
          label="Vyřízeno do 2 dnů"
          value={withinGoal === null ? "–" : `${withinGoal} %`}
          note={
            resolution.total === 0
              ? "za 30 dní nic nevyřízeno"
              : `z ${resolution.total} nahlášení za 30 dní`
          }
        />
      </dl>
      <LastAction item={lastAction} />
    </section>
  )
}

/** „Poslední: Zamítnutí nahlášení · Jana Malá · Hana Kovářová · 3. 12. 16:40 · Celá historie“. */
function LastAction({ item }: { item: AdminStats["lastAction"] }) {
  const history = (
    <Link
      to={ROUTES.admin}
      search={{ stav: "historie" }}
      className="underline underline-offset-4 hover:text-primary"
    >
      Celá historie zásahů
    </Link>
  )
  if (!item) {
    return <p className="text-sm text-muted-foreground">Zatím žádný zásah. {history}</p>
  }
  const link = targetLink(item)
  return (
    <p className="text-sm">
      Poslední: <span className="font-semibold">{actionLabel(item.type)}</span> ·{" "}
      {link ? (
        <Link
          {...link}
          className="underline underline-offset-4 hover:text-primary"
        >
          {item.target.label}
        </Link>
      ) : (
        <span className="text-muted-foreground">Smazáno</span>
      )}{" "}
      · {item.by.name} · {historyTimeLabel(item.at)} · {history}
    </p>
  )
}
