import { useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { CalendarDays, UserRound, Users } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { LocalityFilter } from "@/components/LocalityFilter/LocalityFilter"
import { SearchField } from "@/components/SearchField/SearchField"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { localitiesQueryOptions } from "@/lib/catalog/catalogQueryOptions"
import type { Locality } from "@/lib/catalog/catalogSchemas"
import { ALL_LOCALITIES_SLUG } from "@/lib/catalog/localityOptions"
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
  countLabel,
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

  const searchField = (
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
      className="w-full md:max-w-md xl:w-80 xl:max-w-none xl:shrink-0"
    />
  )

  const panel = panelId ? (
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
  ) : null

  const listProps = { viewerId, search, searchField, panel }

  return (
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
        className={cn(
          // the kit's h-9 is behind a variant: replaced with the same one (see TabBar)
          "w-full gap-1 bg-muted p-1 group-data-[orientation=horizontal]/tabs:h-12 sm:w-fit sm:group-data-[orientation=horizontal]/tabs:h-11.5",
          // a phone shows the open row's panel alone
          panelId && "max-lg:hidden",
        )}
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
        {type === "akce" ? (
          <EventsList {...listProps} />
        ) : type === "lide" ? (
          <UsersList {...listProps} />
        ) : (
          <GroupsList {...listProps} />
        )}
      </TabsContent>
    </Tabs>
  )
}

type ListProps = {
  viewerId: string
  search: DirectorySearch
  searchField: ReactNode
  panel: ReactNode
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
      // a phone needs a 40 px touch target (DESIGN.md › Accessibility)
      className="h-10 gap-1.5 px-3 text-foreground data-[state=active]:border-control-border data-[state=active]:bg-card data-[state=active]:font-semibold group-data-[variant=default]/tabs-list:data-[state=active]:shadow-none sm:h-9.5"
    >
      {/* a phone's switch is the words alone (Figma S-02), they fill its width */}
      <span className="contents max-sm:hidden">{icon}</span>
      {label}
      {/* the space keeps „Akce 540“ apart for a screen reader; flex ignores it */}
      {count === undefined ? null : " "}
      {count === undefined ? null : (
        <span className="text-caption text-muted-foreground">{count}</span>
      )}
    </TabsTrigger>
  )
}

const localityIdOf = (slug: string | undefined, localities: Locality[] | undefined) =>
  slug ? localities?.find((locality) => locality.slug === slug)?.id : undefined

function EventsList({ viewerId, search, searchField, panel }: ListProps) {
  const chip = chipOf(EVENT_CHIPS, search.stav)
  const localities = useQuery(localitiesQueryOptions()).data
  const localityId = localityIdOf(search.lokalita, localities)
  const query = useQuery({
    ...adminEventsQueryOptions(viewerId, {
      filter: chip.filter,
      q: search.q,
      page: search.strana ?? 1,
      localityId,
    }),
    // a locality in the URL waits for the catalog, never all of Czechia for a moment
    enabled: !search.lokalita || localities !== undefined,
  })
  return (
    <DirectoryList
      searchField={searchField}
      panel={panel}
      filter={
        localities ? (
          <EventLocalityFilter
            viewerId={viewerId}
            search={search}
            filter={chip.filter}
            localities={localities}
          />
        ) : null
      }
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
      orderText={
        chip.filter === "hidden"
          ? "nahlášené nahoře, pak nejnovější deaktivace"
          : "nahlášené nahoře, pak nejbližší termín"
      }
    />
  )
}

/**
 * „Lokalita“ after the events' chips (Figma S-02d): the picker of /akce, a city with its
 * districts; its button counts the events the pick would show.
 */
function EventLocalityFilter({
  viewerId,
  search,
  filter,
  localities,
}: {
  viewerId: string
  search: DirectorySearch
  filter: (typeof EVENT_CHIPS)[number]["filter"]
  localities: Locality[]
}) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState<string>()
  const draftId = draft === ALL_LOCALITIES_SLUG ? undefined : localityIdOf(draft, localities)
  const preview = useQuery({
    ...adminEventsQueryOptions(viewerId, { filter, q: search.q, page: 1, localityId: draftId }),
    enabled: draft !== undefined,
  })
  const total = draft === undefined || preview.isPending ? undefined : preview.data?.total
  const pick = (slug: string | undefined) =>
    void navigate({
      to: ROUTES.adminDirectory,
      search: {
        ...search,
        lokalita: slug === ALL_LOCALITIES_SLUG ? undefined : slug,
        strana: undefined,
        id: undefined,
      },
      replace: true,
    })
  return (
    <LocalityFilter
      value={search.lokalita}
      localities={localities}
      onChange={(slug) => pick(slug)}
      onDraftChange={(next) => setDraft(next?.slug)}
      applyLabel={
        total === undefined
          ? "Zobrazit akce"
          : `Zobrazit ${countLabel(total, ["akci", "akce", "akcí"])}`
      }
      // no locality is all of Czechia, on a light chip: it filters nothing
      localityDefault={{ isDefault: search.lokalita === undefined, onReset: () => pick(undefined) }}
    />
  )
}

function UsersList({ viewerId, search, searchField, panel }: ListProps) {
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
      searchField={searchField}
      panel={panel}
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
      orderText={
        chip.filter === "blocked"
          ? "s nahlášením nahoře, pak nejnovější blokace"
          : "s nahlášením nahoře, pak nejnovější"
      }
    />
  )
}

function GroupsList({ viewerId, search, searchField, panel }: ListProps) {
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
      searchField={searchField}
      panel={panel}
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
