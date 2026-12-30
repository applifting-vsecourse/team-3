import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { LocalityFilter } from "@/components/LocalityFilter/LocalityFilter"
import type { Locality } from "@/lib/catalog/catalogSchemas"
import { ALL_LOCALITIES_SLUG } from "@/lib/catalog/localityOptions"

import { adminEventsQueryOptions } from "@/features/admin/api/directoryApi"
import { countLabel, type DirectorySearch, type EVENT_CHIPS } from "@/features/admin/lib/directory"
import { localityIdOf } from "@/features/admin/lib/localityIdOf"

/**
 * „Lokalita“ after the events' chips (Figma S-02d): the picker of /akce, a city with its
 * districts; its button counts the events the pick would show.
 */
export function EventLocalityFilter({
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
