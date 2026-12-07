import { useEffect, useRef, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { History, RefreshCw } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ChipTabs, ChipTabsItem } from "@/components/FilterChip/ChipTabs"
import { chip, chipDefault, FilterChip } from "@/components/FilterChip/FilterChip"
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
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

import {
  reportQueueQueryOptions,
  type ReportQueue as Queue,
  type QueueTarget,
} from "@/features/admin/api/reportQueueApi"
import { ModerationHistory } from "@/features/admin/components/ModerationHistory"
import { Pages } from "@/features/admin/components/Pages"
import { QUEUE_GRID, ReportTargetRow } from "@/features/admin/components/ReportTargetRow"
import { countLabel } from "@/features/admin/lib/directory"
import { isRefused } from "@/features/admin/lib/isRefused"
import {
  queueParams,
  SORTS,
  STATUS_CHIPS,
  targetKeyOf,
  TYPE_CHIPS,
  type ReportQueueSearch,
} from "@/features/admin/lib/reportQueue"

type ReportQueueProps = {
  viewerId: string
  search: ReportQueueSearch
  /** The decisions of an open target's expanded row: the interventions come from the route. */
  decisions: (target: QueueTarget) => ReactNode
  /** „Zamítnout vybrané“ of the picked rows, with its dialog; `onDone` clears the pick. */
  dismissSelected: (picked: QueueTarget[], onDone: () => void) => ReactNode
}

/**
 * Nahlášení in Správa HobbyHubu (#71, Figma S-01d, S-01): the reported targets, one row each
 * with all its reports, filtered by status and type and ordered; a row expands to what people
 * wrote, the context and the decision, which answers all its reports. On desktop open targets
 * can be dismissed in bulk. Everything but the selection is in the URL.
 */
export function ReportQueue({ viewerId, search, decisions, dismissSelected }: ReportQueueProps) {
  const navigate = useNavigate()
  const params = queueParams(search)
  const query = useQuery(reportQueueQueryOptions(viewerId, params))
  const data = query.data
  const isHistory = search.stav === "historie"
  // a phone scrolls the chips: the picked „Historie zásahů“ at the end must be in view, also
  // once the counts have come and made the chips before it wider
  const historyChip = useRef<HTMLButtonElement>(null)
  const hasCounts = data !== undefined
  useEffect(() => {
    if (isHistory) historyChip.current?.scrollIntoView?.({ block: "nearest", inline: "end" })
  }, [isHistory, hasCounts])
  const isOpenStatus = !isHistory && params.status === "open"
  const go = (next: Partial<ReportQueueSearch>) =>
    void navigate({ to: ROUTES.admin, search: { ...search, ...next }, replace: true })
  const statusChip = STATUS_CHIPS.find((item) => item.status === params.status)!
  const tab = isHistory ? "historie" : statusChip.value
  // a page past the end — all of page 2 dismissed, an old link `?strana=9` — would say „Nic
  // nečeká“ while page 1 has rows (review #698): back to the last page that has them
  const isPastEnd =
    !isHistory &&
    data !== undefined &&
    !query.isPlaceholderData &&
    data.targets.length === 0 &&
    data.page > 1
  const lastPage = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  useEffect(() => {
    if (!isPastEnd) return
    void navigate({
      to: ROUTES.admin,
      search: { ...search, strana: lastPage === 1 ? undefined : lastPage },
      replace: true,
    })
  }, [isPastEnd, lastPage, navigate, search])

  return (
    <Tabs
      value={tab}
      // another status: its own rows, from the first page, none expanded, no history filters
      onValueChange={(stav) =>
        go({
          stav: stav === "otevrena" ? undefined : (stav as ReportQueueSearch["stav"]),
          strana: undefined,
          otevreny: undefined,
          filtr: undefined,
          obdobi: undefined,
          q: undefined,
        })
      }
      className="gap-4"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-6">
        <ChipTabs
          aria-label="Stav"
          className="w-auto"
        >
          {STATUS_CHIPS.map((item) => (
            <ChipTabsItem
              key={item.value}
              value={item.value}
              count={data?.counts[item.status]}
            >
              {item.label}
            </ChipTabsItem>
          ))}
          <ChipTabsItem
            ref={historyChip}
            value="historie"
          >
            <History />
            Historie zásahů
          </ChipTabsItem>
        </ChipTabs>
        {isHistory ? null : (
          <>
            <TypeChips
              value={TYPE_CHIPS.find((item) => item.type === params.type)!.value}
              onChange={(typ) =>
                go({
                  typ: typ === "vse" ? undefined : (typ as ReportQueueSearch["typ"]),
                  strana: undefined,
                  otevreny: undefined,
                })
              }
            />
            <SortChip
              value={SORTS.find((item) => item.sort === params.sort)!.value}
              onChange={(razeni) =>
                go({
                  razeni:
                    razeni === "nejstarsi" ? undefined : (razeni as ReportQueueSearch["razeni"]),
                  strana: undefined,
                })
              }
            />
          </>
        )}
      </div>
      <TabsContent value="historie">
        {isHistory ? (
          <ModerationHistory
            viewerId={viewerId}
            search={search}
          />
        ) : null}
      </TabsContent>
      <TabsContent
        value={statusChip.value}
        className="flex flex-col gap-4"
      >
        {query.error ? (
          <Alert variant="destructive">
            <AlertTitle>Nahlášení se nepodařilo načíst</AlertTitle>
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
            aria-label="Načítám nahlášení"
          >
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : isPastEnd ? null : data.targets.length === 0 ? (
          <p className="text-muted-foreground">
            {isOpenStatus
              ? "Nic nečeká. Co lidé nahlásí u akce, profilu, skupiny nebo hodnocení, objeví se tady."
              : "Tady zatím nic není."}
          </p>
        ) : (
          <Rows
            // a new list: nothing selected from the last one
            key={JSON.stringify(params)}
            data={data}
            search={search}
            isPlaceholder={query.isPlaceholderData}
            isSelectable={isOpenStatus}
            decisions={decisions}
            dismissSelected={dismissSelected}
            onToggle={(key) => go({ otevreny: search.otevreny === key ? undefined : key })}
          />
        )}
        <p className="text-sm text-muted-foreground">
          Kdo nahlásil, vidíš jen ty – nahlášený se to nikdy nedozví.
        </p>
      </TabsContent>
    </Tabs>
  )
}

/** Vše, Akce, Skupiny, Uživatelé, Hodnocení: one picked, as the okolí chips of /akce. */
function TypeChips({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <ToggleGroup
      type="single"
      aria-label="Co je nahlášené"
      value={value}
      // a single group can be emptied by a second click; the type stays then
      onValueChange={(next) => {
        if (next) onChange(next)
      }}
      spacing={2}
      className="flex-wrap"
    >
      {TYPE_CHIPS.map((item) => (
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
  )
}

/** „Nejstarší první ▾“ at the end of the row (Figma S-01d). */
function SortChip({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const label = SORTS.find((item) => item.value === value)!.label
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <FilterChip
          filterName="Řazení"
          className="w-fit lg:ml-auto"
        >
          {label}
        </FilterChip>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="rounded-2xl border-card-border p-1.5"
      >
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={onChange}
        >
          {SORTS.map((item) => (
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

type RowsProps = {
  data: Queue
  search: ReportQueueSearch
  isPlaceholder: boolean
  isSelectable: boolean
  decisions: (target: QueueTarget) => ReactNode
  dismissSelected: ReportQueueProps["dismissSelected"]
  onToggle: (key: string) => void
}

/** The heads, the rows and the pages, with the selection for „Zamítnout vybrané“. */
function Rows({
  data,
  search,
  isPlaceholder,
  isSelectable,
  decisions,
  dismissSelected,
  onToggle,
}: RowsProps) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const now = new Date()
  const picked = data.targets.filter((target) => selected.has(targetKeyOf(target)))
  return (
    <div className="flex flex-col gap-4">
      {isSelectable ? (
        // bulk on desktop only (Figma S-01d): a phone decides one target at a time (S-01)
        <div className="flex items-center gap-3 max-lg:hidden">
          <span className="text-sm text-muted-foreground">Vybráno {picked.length}</span>
          {dismissSelected(picked, () => setSelected(new Set()))}
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground lg:hidden">
        {countLabel(data.total, ["cíl", "cíle", "cílů"])}
      </p>
      <div>
        <div
          aria-hidden
          className={cn(
            "hidden border-b border-border pb-2 text-caption font-semibold text-muted-foreground lg:grid",
            QUEUE_GRID,
          )}
        >
          <span />
          <span>Co je nahlášené</span>
          <span>Typ</span>
          <span>Důvody</span>
          <span>Počet</span>
          <span>Nahlásili</span>
          <span>{isSelectable ? "Čeká" : "Rozhodnuto"}</span>
          <span />
        </div>
        <ul
          className={cn(
            // a phone: cards apart (Figma S-01); desktop: table rows
            "flex flex-col gap-3 lg:gap-0 lg:divide-y lg:divide-border lg:border-b lg:border-border",
            // the next page is on its way: the old one stays, quieter
            isPlaceholder && "opacity-60",
          )}
        >
          {data.targets.map((target) => {
            const key = targetKeyOf(target)
            return (
              <ReportTargetRow
                key={key}
                target={target}
                now={now}
                isExpanded={search.otevreny === key}
                onToggle={() => onToggle(key)}
                selection={
                  isSelectable
                    ? {
                        isSelected: selected.has(key),
                        onChange: (isSelected) =>
                          setSelected((current) => {
                            const next = new Set(current)
                            if (isSelected) next.add(key)
                            else next.delete(key)
                            return next
                          }),
                      }
                    : null
                }
                decisions={isSelectable ? decisions(target) : null}
              />
            )
          })}
        </ul>
      </div>
      <Pages
        search={search}
        label="Stránky nahlášení"
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
      />
    </div>
  )
}
