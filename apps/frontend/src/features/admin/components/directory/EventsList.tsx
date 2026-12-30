import { useQuery } from "@tanstack/react-query"

import { localitiesQueryOptions } from "@/lib/catalog/catalogQueryOptions"

import { adminEventsQueryOptions } from "@/features/admin/api/directoryApi"
import { chipOf, EVENT_CHIPS } from "@/features/admin/lib/directory"
import { EVENT_COLUMNS, EVENT_GRID } from "@/features/admin/lib/directoryColumns"
import { localityIdOf } from "@/features/admin/lib/localityIdOf"

import { DirectoryList } from "./DirectoryList"
import type { DirectoryListProps } from "./directoryListProps"
import { EventLocalityFilter } from "./EventLocalityFilter"
import { EventRow } from "./EventRow"

export function EventsList({ viewerId, search, searchField, panel }: DirectoryListProps) {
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
