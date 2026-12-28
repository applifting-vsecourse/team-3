import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"

import { type AdminStats } from "@/features/admin/api/statsApi"
import { actionLabel, historyTimeLabel, targetLink } from "@/features/admin/lib/history"

/** „Poslední: Zamítnutí nahlášení · Jana Malá · Hana Kovářová · 3. 12. 16:40 · Celá historie“. */
export function StatsLastAction({ item }: { item: AdminStats["lastAction"] }) {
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
