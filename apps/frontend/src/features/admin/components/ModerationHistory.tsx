import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { Download, Loader2, RefreshCw } from "lucide-react"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { chip, chipDefault, FilterChip } from "@/components/FilterChip/FilterChip"
import { SearchField } from "@/components/SearchField/SearchField"
import { StatusBadge } from "@/components/StatusBadge/StatusBadge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

import {
  downloadHistoryCsv,
  historyQueryOptions,
  type HistoryItem,
} from "@/features/admin/api/historyApi"
import { Pages } from "@/features/admin/components/Pages"
import { RevertDialog } from "@/features/admin/components/RevertDialog"
import { countLabel } from "@/features/admin/lib/directory"
import {
  actionLabel,
  HISTORY_CHIPS,
  HISTORY_PERIODS,
  historyMetaLine,
  historyParams,
  historyStatus,
  historyTimeLabel,
  reportCountCell,
  targetKindLabel,
  targetLink,
} from "@/features/admin/lib/history"
import type { ReportQueueSearch } from "@/features/admin/lib/reportQueue"

// Kdy, Kdo, Zásah, Cíl, Důvod, Nahlášení, Stav, Vrátit (Figma S-01hd)
const HISTORY_GRID =
  "lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.6fr)_minmax(0,2fr)_minmax(0,0.6fr)_minmax(10rem,1.1fr)_6rem]"

type ModerationHistoryProps = {
  viewerId: string
  search: ReportQueueSearch
}

/**
 * „Historie zásahů“ in Nahlášení (#71, B-063, Figma S-01hd, S-01h): every intervention and
 * dismissal, newest first, with who, when, the target, the reason, how many reports it closed and
 * whether it holds; „Vrátit“ on one that does and can go back. Searched, filtered and exported as
 * CSV with the same filters. A table on desktop, cards on a phone. Everything is in the URL.
 */
export function ModerationHistory({ viewerId, search }: ModerationHistoryProps) {
  const navigate = useNavigate()
  const params = historyParams(search)
  const query = useQuery(historyQueryOptions(viewerId, params))
  const data = query.data
  const [isExporting, setIsExporting] = useState(false)
  const go = (next: Partial<ReportQueueSearch>) =>
    void navigate({
      to: ROUTES.admin,
      search: { ...search, ...next, strana: undefined },
      replace: true,
    })

  const exportButton = (
    <Button
      variant="outline"
      disabled={isExporting}
      className="max-lg:h-10 max-lg:border-0 max-lg:px-0"
      onClick={() => {
        setIsExporting(true)
        downloadHistoryCsv(params)
          .catch((error: Error) => toast.error(error.message))
          .finally(() => setIsExporting(false))
      }}
    >
      {isExporting ? <Loader2 className="animate-spin" /> : <Download />}
      Export CSV
    </Button>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <SearchField
          value={search.q}
          onChange={(q) => go({ q })}
          label="Hledat zásah"
          className="w-full lg:w-64"
        />
        <ToggleGroup
          type="single"
          aria-label="Čeho se zásah týkal"
          value={HISTORY_CHIPS.find((item) => item.filter === params.filter)!.value}
          // a single group can be emptied by a second click; the chip stays then
          onValueChange={(next) => {
            if (!next) return
            go({ filtr: next === "vse" ? undefined : (next as ReportQueueSearch["filtr"]) })
          }}
          spacing={2}
          className="w-full flex-nowrap overflow-x-auto lg:w-auto lg:flex-wrap"
        >
          {HISTORY_CHIPS.map((item) => (
            <ToggleGroupItem
              key={item.value}
              value={item.value}
              variant="outline"
              className={cn(
                chip,
                chipDefault,
                "data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:font-semibold data-[state=on]:text-background",
              )}
            >
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <PeriodChip
          value={HISTORY_PERIODS.find((item) => item.period === params.period)!.value}
          onChange={(value) =>
            go({ obdobi: value === "vse" ? undefined : (value as ReportQueueSearch["obdobi"]) })
          }
        />
        <div className="max-lg:hidden lg:ml-auto">{exportButton}</div>
      </div>
      {query.error ? (
        <Alert variant="destructive">
          <AlertTitle>Historii se nepodařilo načíst</AlertTitle>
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
        </Alert>
      ) : !data ? (
        <div
          className="flex flex-col gap-3"
          aria-busy
          aria-label="Načítám historii"
        >
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 lg:hidden">
            <p className="text-sm text-muted-foreground">
              {countLabel(data.total, ["zásah", "zásahy", "zásahů"])} · nejnovější nahoře
            </p>
            {exportButton}
          </div>
          {data.items.length === 0 ? (
            <p className="text-muted-foreground">
              {params.q || params.filter !== "all" || params.period !== "all"
                ? "Nic takového v historii není."
                : "Zatím žádný zásah. Každé rozhodnutí o nahlášení se objeví tady."}
            </p>
          ) : (
            <div>
              <div
                aria-hidden
                className={cn(
                  "grid gap-4 border-b border-border pb-2 text-sm text-muted-foreground max-lg:hidden",
                  HISTORY_GRID,
                )}
              >
                <span>Kdy</span>
                <span>Kdo</span>
                <span>Zásah</span>
                <span>Cíl</span>
                <span>Důvod</span>
                <span>Nahlášení</span>
                <span>Stav</span>
                <span />
              </div>
              <ul
                className={cn(
                  // a phone: cards apart (Figma S-01h); desktop: table rows
                  "flex flex-col gap-3 lg:gap-0 lg:divide-y lg:divide-border lg:border-b lg:border-border",
                  query.isPlaceholderData && "opacity-60",
                )}
              >
                {data.items.map((item) => (
                  <HistoryRow
                    key={item.id}
                    item={item}
                  />
                ))}
              </ul>
            </div>
          )}
          <Pages
            search={search}
            label="Stránky historie"
            page={data.page}
            pageSize={data.pageSize}
            total={data.total}
          />
        </>
      )}
    </div>
  )
}

/** One intervention: a table row on desktop, a card on a phone (Figma S-01h). */
function HistoryRow({ item }: { item: HistoryItem }) {
  const status = historyStatus(item)
  const link = targetLink(item)
  const target = (
    <span className="flex min-w-0 flex-col max-lg:flex-row max-lg:flex-wrap max-lg:gap-x-1">
      <span className="text-sm text-muted-foreground lg:text-caption">
        {targetKindLabel(item.targetType)}
        <span className="lg:hidden"> ·</span>
      </span>
      {link ? (
        <Link
          {...link}
          className="text-sm break-words underline underline-offset-4 hover:text-primary"
        >
          {item.target.label}
        </Link>
      ) : (
        <span className="text-sm text-muted-foreground">Smazáno</span>
      )}
    </span>
  )
  const reason = item.reason ? (
    <p className="text-sm break-words">
      <ColumnName>Důvod</ColumnName>„{item.reason}“
    </p>
  ) : (
    <p className="text-sm text-muted-foreground">
      <ColumnName>Důvod</ColumnName>bez důvodu
    </p>
  )
  return (
    <li
      className={cn(
        "grid gap-x-4 gap-y-1 py-4 lg:items-start",
        HISTORY_GRID,
        "max-lg:rounded-2xl max-lg:border max-lg:border-card-border max-lg:bg-card max-lg:px-4",
      )}
    >
      {/* desktop: the cells in the columns */}
      <span className="text-sm max-lg:hidden">
        <ColumnName>Kdy</ColumnName>
        {historyTimeLabel(item.at)}
      </span>
      <span className="text-sm max-lg:hidden">
        <ColumnName>Kdo</ColumnName>
        {item.by.name}
      </span>
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-semibold">{actionLabel(item.type)}</span>
        <span className="whitespace-nowrap lg:hidden">
          <ColumnName>Stav</ColumnName>
          <StatusBadge status={{ kind: "moderation", ...status }} />
        </span>
      </div>
      {target}
      {reason}
      <span className="text-sm max-lg:hidden">
        <ColumnName>Nahlášení</ColumnName>
        {reportCountCell(item.reportCount)}
      </span>
      {/* „Vráceno 20. 11. 18:06“ on one line (Figma S-01hd) */}
      <span className="whitespace-nowrap max-lg:hidden">
        <ColumnName>Stav</ColumnName>
        <StatusBadge status={{ kind: "moderation", ...status }} />
      </span>
      {/* a phone: the meta line with „Vrátit“ beside it */}
      <div className="flex items-center justify-between gap-3 lg:justify-end">
        <span className="text-caption text-muted-foreground lg:hidden">
          {historyMetaLine(item)}
        </span>
        {item.canRevert ? <RevertDialog item={item} /> : null}
      </div>
    </li>
  )
}

/**
 * The column name for a screen reader: the header row is visual only (aria-hidden),
 * so without it a row reads as bare „3“, „Platí“.
 */
function ColumnName({ children }: { children: string }) {
  return <span className="sr-only">{children}: </span>
}

/** „Období ▾“ (Figma S-01hd): the last 7, 30, 90 days or all of it. */
function PeriodChip({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const picked = HISTORY_PERIODS.find((item) => item.value === value)!
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <FilterChip
          filterName="Období"
          isSelected={picked.value !== "vse"}
          className="w-fit"
        >
          {picked.value === "vse" ? "Období" : picked.label}
        </FilterChip>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="rounded-2xl border-card-border p-1.5"
      >
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={onChange}
        >
          {HISTORY_PERIODS.map((item) => (
            <DropdownMenuRadioItem
              key={item.value}
              value={item.value}
              className="rounded-lg py-2"
            >
              {item.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
