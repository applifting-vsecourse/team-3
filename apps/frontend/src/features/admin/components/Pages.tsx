import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"

import type { ReportQueueSearch } from "@/features/admin/lib/reportQueue"

/** „1–20 z 43“ with Předchozí and Další, in the URL of /sprava (Nahlášení and its history). */
export function Pages({
  search,
  label,
  page,
  pageSize,
  total,
}: {
  search: ReportQueueSearch
  /** „Stránky nahlášení“, „Stránky historie“. */
  label: string
  page: number
  pageSize: number
  total: number
}) {
  if (total <= pageSize) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  return (
    <nav
      aria-label={label}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-sm text-muted-foreground">
        {from}–{to} z {total}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button
            variant="outline"
            asChild
          >
            <Link
              to={ROUTES.admin}
              search={{
                ...search,
                strana: page - 1 === 1 ? undefined : page - 1,
                otevreny: undefined,
              }}
            >
              Předchozí
            </Link>
          </Button>
        ) : null}
        {to < total ? (
          <Button
            variant="outline"
            asChild
          >
            <Link
              to={ROUTES.admin}
              search={{ ...search, strana: page + 1, otevreny: undefined }}
            >
              Další
            </Link>
          </Button>
        ) : null}
      </div>
    </nav>
  )
}
