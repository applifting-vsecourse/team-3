import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { CalendarDays, UserRound, Users } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { SearchField } from "@/components/SearchField/SearchField"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

import {
  adminEventsQueryOptions,
  adminGroupsQueryOptions,
  adminSummaryQueryOptions,
  adminUsersQueryOptions,
  type AdminEventDetail,
  type AdminUserDetail,
} from "@/features/admin/api/directoryApi"
import { DirectoryList } from "@/features/admin/components/DirectoryList"
import {
  EVENT_COLUMNS,
  EVENT_GRID,
  EventRow,
  GROUP_COLUMNS,
  GROUP_GRID,
  GroupRow,
  USER_COLUMNS,
  USER_GRID,
  UserRow,
} from "@/features/admin/components/DirectoryRows"
import { EventPanel } from "@/features/admin/components/EventPanel"
import { UserPanel } from "@/features/admin/components/UserPanel"
import {
  chipOf,
  EVENT_CHIPS,
  GROUP_CHIPS,
  USER_CHIPS,
  type DirectorySearch,
  type DirectoryType,
} from "@/features/admin/lib/directory"

type DirectoryViewProps = {
  viewerId: string
  search: DirectorySearch
  /** Deaktivovat / Obnovit on the event's panel (the events feature's dialogs). */
  eventActions: (event: AdminEventDetail) => ReactNode
  /** Zablokovat / Odblokovat on the user's panel. */
  userActions: (user: AdminUserDetail) => ReactNode
}

const SEARCH_LABELS: Record<DirectoryType, string> = {
  akce: "Hledat název, organizátora nebo místo",
  skupiny: "Hledat skupinu nebo lokalitu",
  lide: "Hledat jméno nebo e-mail",
}

/**
 * „Akce a lidé“ (#353, Figma S-02d, S-02ud, S-02, S-02u): the switch Akce / Skupiny / Lidé, the
 * search, the chips and the list; an open row's panel beside it on desktop, on a phone in its
 * place. Everything is in the URL, so the back button and a shared link keep it.
 */
export function DirectoryView({ viewerId, search, eventActions, userActions }: DirectoryViewProps) {
  const navigate = useNavigate()
  const summary = useQuery(adminSummaryQueryOptions(viewerId))
  const type = search.typ
  // groups open their own page: no panel
  const panelId = type === "skupiny" ? undefined : search.id

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className={cn("flex min-w-0 flex-1 flex-col", panelId && "max-lg:hidden")}>
        <Tabs
          value={type}
          className="gap-4"
          onValueChange={(typ) =>
            void navigate({
              to: ROUTES.adminDirectory,
              // another list: its own chips, search and page
              search: { typ: typ as DirectoryType },
              replace: true,
            })
          }
        >
          <TabsList
            aria-label="Co hledáš"
            className="h-11 w-full border border-control-border bg-muted sm:w-fit"
          >
            <SwitchItem
              value="akce"
              icon={<CalendarDays />}
              label="Akce"
              count={summary.data?.events}
            />
            <SwitchItem
              value="skupiny"
              icon={<Users />}
              label="Skupiny"
              count={summary.data?.groups}
            />
            <SwitchItem
              value="lide"
              icon={<UserRound />}
              label="Lidé"
              count={summary.data?.users}
            />
          </TabsList>
          <TabsContent
            value={type}
            className="flex flex-col gap-4"
          >
            <SearchField
              // a new field for another list: its own text
              key={type}
              value={search.q}
              onChange={(q) =>
                void navigate({
                  to: ROUTES.adminDirectory,
                  search: { ...search, q, strana: undefined },
                  replace: true,
                })
              }
              label={SEARCH_LABELS[type]}
              className="w-full lg:max-w-md"
            />
            {type === "akce" ? (
              <EventsList
                viewerId={viewerId}
                search={search}
              />
            ) : type === "lide" ? (
              <UsersList
                viewerId={viewerId}
                search={search}
              />
            ) : (
              <GroupsList
                viewerId={viewerId}
                search={search}
              />
            )}
          </TabsContent>
        </Tabs>
      </div>
      {panelId ? (
        <aside
          aria-label="Detail"
          className="flex flex-col lg:sticky lg:top-24 lg:w-100 lg:shrink-0 lg:rounded-2xl lg:border lg:border-card-border lg:bg-card lg:p-6"
        >
          {type === "akce" ? (
            <EventPanel
              key={panelId}
              viewerId={viewerId}
              eventId={panelId}
              search={search}
              actions={eventActions}
            />
          ) : (
            <UserPanel
              key={panelId}
              viewerId={viewerId}
              userId={panelId}
              search={search}
              actions={userActions}
            />
          )}
        </aside>
      ) : null}
    </div>
  )
}

function SwitchItem({
  value,
  icon,
  label,
  count,
}: {
  value: DirectoryType
  icon: ReactNode
  label: string
  count: number | undefined
}) {
  return (
    <TabsTrigger
      value={value}
      // the active one on a card with its edge, not the kit's shadow (DESIGN.md › Surfaces)
      className="h-9 gap-1.5 px-3 data-[state=active]:border-control-border data-[state=active]:bg-card data-[state=active]:font-semibold data-[state=active]:text-foreground group-data-[variant=default]/tabs-list:data-[state=active]:shadow-none"
    >
      {icon}
      {label}
      {/* the space keeps „Akce 540“ apart for a screen reader; flex ignores it */}
      {count === undefined ? null : " "}
      {count === undefined ? null : (
        <span className="text-caption text-muted-foreground">{count}</span>
      )}
    </TabsTrigger>
  )
}

function EventsList({ viewerId, search }: { viewerId: string; search: DirectorySearch }) {
  const chip = chipOf(EVENT_CHIPS, search.stav)
  const query = useQuery(
    adminEventsQueryOptions(viewerId, {
      filter: chip.filter,
      q: search.q,
      page: search.strana ?? 1,
    }),
  )
  return (
    <DirectoryList
      search={search}
      chips={EVENT_CHIPS}
      chip={chip}
      query={query}
      columns={EVENT_COLUMNS}
      gridClass={EVENT_GRID}
      renderRow={(event) => (
        <EventRow
          key={event.id}
          event={event}
          search={search}
        />
      )}
      emptyText="Žádná akce neodpovídá hledání a filtru."
      orderText="nahlášené nahoře, pak nejbližší termín"
    />
  )
}

function UsersList({ viewerId, search }: { viewerId: string; search: DirectorySearch }) {
  const chip = chipOf(USER_CHIPS, search.stav)
  const query = useQuery(
    adminUsersQueryOptions(viewerId, {
      filter: chip.filter,
      q: search.q,
      page: search.strana ?? 1,
    }),
  )
  return (
    <DirectoryList
      search={search}
      chips={USER_CHIPS}
      chip={chip}
      query={query}
      columns={USER_COLUMNS}
      gridClass={USER_GRID}
      renderRow={(user) => (
        <UserRow
          key={user.id}
          user={user}
          search={search}
        />
      )}
      emptyText="Nikdo neodpovídá hledání a filtru."
      orderText="s nahlášením nahoře, pak nejnovější"
    />
  )
}

function GroupsList({ viewerId, search }: { viewerId: string; search: DirectorySearch }) {
  const chip = chipOf(GROUP_CHIPS, search.stav)
  const query = useQuery(
    adminGroupsQueryOptions(viewerId, {
      filter: chip.filter,
      q: search.q,
      page: search.strana ?? 1,
    }),
  )
  return (
    <DirectoryList
      search={search}
      chips={GROUP_CHIPS}
      chip={chip}
      query={query}
      columns={GROUP_COLUMNS}
      gridClass={GROUP_GRID}
      renderRow={(group) => (
        <GroupRow
          key={group.id}
          group={group}
        />
      )}
      emptyText="Žádná skupina neodpovídá hledání a filtru."
      orderText="nahlášené nahoře, pak podle názvu"
    />
  )
}
