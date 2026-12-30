import { type ReactNode } from "react"

import { type DirectorySearch } from "@/features/admin/lib/directory"

export type DirectoryListProps = {
  viewerId: string
  search: DirectorySearch
  searchField: ReactNode
  panel: ReactNode
}
