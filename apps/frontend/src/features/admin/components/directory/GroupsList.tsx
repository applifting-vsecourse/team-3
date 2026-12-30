import { useQuery } from "@tanstack/react-query"

import { adminGroupsQueryOptions } from "@/features/admin/api/directoryApi"
import { chipOf, GROUP_CHIPS } from "@/features/admin/lib/directory"
import { GROUP_COLUMNS, GROUP_GRID } from "@/features/admin/lib/directoryColumns"

import { DirectoryList } from "./DirectoryList"
import type { DirectoryListProps } from "./directoryListProps"
import { GroupRow } from "./GroupRow"

export function GroupsList({ viewerId, search, searchField, panel }: DirectoryListProps) {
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
