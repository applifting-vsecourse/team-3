import { type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { CalendarDays, UserRound, Users } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { SearchField } from "@/components/SearchField/SearchField"
import { Tabs, TabsContent, TabsList } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

import {
  adminSummaryQueryOptions,
  type AdminEventDetail,
  type AdminUserDetail,
} from "@/features/admin/api/directoryApi"
import { type DirectorySearch, type DirectoryType } from "@/features/admin/lib/directory"

import { DirectorySwitchItem } from "./DirectorySwitchItem"
import { EventPanel } from "./EventPanel"
import { EventsList } from "./EventsList"
import { GroupsList } from "./GroupsList"
import { UserPanel } from "./UserPanel"
import { UsersList } from "./UsersList"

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
        <DirectorySwitchItem
          value="akce"
          icon={<CalendarDays />}
          label="Akce"
          count={summary.data?.events}
        />
        <DirectorySwitchItem
          value="skupiny"
          icon={<Users />}
          label="Skupiny"
          count={summary.data?.groups}
        />
        <DirectorySwitchItem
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
