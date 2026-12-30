import { useQuery } from "@tanstack/react-query"

import { adminUsersQueryOptions } from "@/features/admin/api/directoryApi"
import { chipOf, USER_CHIPS } from "@/features/admin/lib/directory"
import { USER_COLUMNS, USER_GRID } from "@/features/admin/lib/directoryColumns"

import { DirectoryList } from "./DirectoryList"
import type { DirectoryListProps } from "./directoryListProps"
import { UserRow } from "./UserRow"

export function UsersList({ viewerId, search, searchField, panel }: DirectoryListProps) {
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
