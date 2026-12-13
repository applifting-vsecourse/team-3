import { useEffect, type ReactNode } from "react"
import type { UseQueryResult } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { Flag, RefreshCw } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ChipTabs, ChipTabsItem } from "@/components/FilterChip/ChipTabs"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

import type { DirectorySearch } from "@/features/admin/lib/directory"
import { isRefused } from "@/features/admin/lib/isRefused"

type Chip = { value: string; label: string; filter: string }

type Page<Item> = {
  items: Item[]
  total: number
  page: number
  pageSize: number
  counts: Record<string, number>
}

type DirectoryListProps<Item> = {
  search: DirectorySearch
  chips: readonly Chip[]
  chip: Chip
  query: UseQueryResult<Page<Item>>
  /** The column heads on desktop, laid out like a row (`gridClass`). */
  columns: readonly string[]
  /** The desktop grid of a row and the heads: the same columns. */
  gridClass: string
  renderRow: (item: Item) => ReactNode
  /** What the list would hold, for its empty state. */
  emptyText: string
  /** „nahlášené nahoře, pak nejbližší termín“: why the order is what it is. */
  orderText: string
  /** A filter after the chips, e.g. the events' „Lokalita“. */
  filter?: ReactNode
  /** The search, before the chips in their row on desktop (Figma S-02d). */
  searchField: ReactNode
  /** An open row's panel: beside the rows on desktop, in place of everything on a phone. */
  panel: ReactNode
}

/**
 * One list of „Akce a lidé“ (#353, Figma S-02d, S-02): the search and the chips with their counts
 * in one row across the page, under them the rows (a table on desktop, stacked on a phone) with
 * the pages, and an open row's panel beside the rows. Loading, empty and error, as every list.
 */
export function DirectoryList<Item>({
  search,
  chips,
  chip,
  query,
  columns,
  gridClass,
  renderRow,
  emptyText,
  orderText,
  filter,
  searchField,
  panel,
}: DirectoryListProps<Item>) {
  const data = query.data
  const navigate = useNavigate()
  // a page past the end — the last row of the last page acted on, an old link `?strana=9` —
  // would be an empty list without „Předchozí“: back to the last page that has rows
  const isPastEnd =
    data !== undefined && !query.isPlaceholderData && data.items.length === 0 && data.page > 1
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  useEffect(() => {
    if (!isPastEnd) return
    void navigate({
      to: ROUTES.adminDirectory,
      search: { ...search, strana: lastPage === 1 ? undefined : lastPage },
      replace: true,
    })
  }, [isPastEnd, lastPage, navigate, search])
  return (
    <Tabs
      value={chip.value}
      // replace, as Moje's chips: switching shouldn't fill the back button
      onValueChange={(stav) =>
        void navigate({
          to: ROUTES.adminDirectory,
          search: { ...search, stav, strana: undefined },
          replace: true,
        })
      }
      className="gap-4"
    >
      <div
        className={cn(
          "flex min-w-0 flex-col gap-4 xl:flex-row xl:items-center xl:gap-2",
          panel && "max-lg:hidden",
        )}
      >
        {searchField}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ChipTabs
            aria-label="Stav"
            className={filter ? "w-auto" : undefined}
          >
            {chips.map((item) => (
              <ChipTabsItem
                key={item.value}
                value={item.value}
                count={data?.counts[item.filter]}
              >
                {/* the reported ones carry the flag of the rows' „Proč pozornost“ (Figma S-02d) */}
                {item.filter === "reported" ? (
                  <Flag
                    aria-hidden
                    className="size-4"
                  />
                ) : null}
                {item.label}
              </ChipTabsItem>
            ))}
          </ChipTabs>
          {filter}
        </div>
      </div>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <TabsContent
          value={chip.value}
          className={cn("flex min-w-0 flex-1 flex-col gap-4", panel && "max-lg:hidden")}
        >
          {query.error ? (
            <Alert variant="destructive">
              <AlertTitle>Seznam se nepodařilo načíst</AlertTitle>
              {isRefused(query.error) ? (
                // the API's reason: trying again won't help, it isn't the connection (#441)
                <AlertDescription>{query.error.message}</AlertDescription>
              ) : (
                <AlertDescription className="flex items-center justify-between gap-3">
                  <span>Zkontroluj připojení a zkus to znovu.</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void query.refetch()}
                  >
                    <RefreshCw className="size-4" />
                    Zkusit znovu
                  </Button>
                </AlertDescription>
              )}
            </Alert>
          ) : !data ? (
            <div
              className="flex flex-col gap-3"
              aria-busy
              aria-label="Načítám seznam"
            >
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : data.items.length === 0 && !isPastEnd ? (
            <p className="text-muted-foreground">{emptyText}</p>
          ) : (
            <>
              <div
                aria-hidden
                className={cn(
                  "hidden border-b border-border pb-2 text-caption font-semibold text-muted-foreground lg:grid",
                  gridClass,
                )}
              >
                {columns.map((column) => (
                  <span key={column}>{column}</span>
                ))}
              </div>
              <ul
                className={cn(
                  "flex flex-col divide-y divide-border",
                  // the next page is on its way: the old one stays, quieter
                  query.isPlaceholderData && "opacity-60",
                )}
              >
                {data.items.map(renderRow)}
              </ul>
              <Pages
                search={search}
                page={data.page}
                pageSize={data.pageSize}
                total={data.total}
                orderText={orderText}
              />
            </>
          )}
        </TabsContent>
        {panel}
      </div>
    </Tabs>
  )
}

/** „Předchozí“ and „Další“ as words alone (Figma S-02d, S-02). */
function Pages({
  search,
  page,
  pageSize,
  total,
  orderText,
}: {
  search: DirectorySearch
  page: number
  pageSize: number
  total: number
  orderText: string
}) {
  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  const hasNext = to < total
  return (
    <nav
      aria-label="Stránky seznamu"
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-sm text-muted-foreground">
        {from}–{to} z {total} · {orderText}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button
            variant="outline"
            asChild
          >
            <Link
              to={ROUTES.adminDirectory}
              search={{ ...search, strana: page - 1 === 1 ? undefined : page - 1 }}
            >
              Předchozí
            </Link>
          </Button>
        ) : null}
        {hasNext ? (
          <Button
            variant="outline"
            asChild
          >
            <Link
              to={ROUTES.adminDirectory}
              search={{ ...search, strana: page + 1 }}
            >
              Další
            </Link>
          </Button>
        ) : null}
      </div>
    </nav>
  )
}
