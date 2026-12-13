import { useId, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { RefreshCw, Search } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ChipTabs, ChipTabsItem } from "@/components/FilterChip/ChipTabs"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { friendListsQueryOptions } from "@/features/friends/api/friendsQueryOptions"
import type { FriendLists } from "@/features/friends/api/friendsSchemas"
import { FriendRequestRow, FriendRow, ROWS } from "@/features/friends/components/FriendRows"
import {
  initialFriendsTab,
  matchesName,
  pendingRequestCount,
  type FriendsTab,
} from "@/features/friends/lib/friends"

export const NO_ONE_YET = "Zatím tu nikoho nemáš. Přátele si přidáš na jejich profilu."
/** The page's empty friends (#474): the way on is under it, Najdi parťáka and the invite. */
export const NO_FRIENDS_YET = "Zatím tu nikoho nemáš. Najdi parťáky z okolí, nebo pozvi kamaráda."
export const INVITE_WARNING =
  "Kdo se přes odkaz zaregistruje, pošle ti žádost o přátelství. Přijmi jen ty, které znáš – přátelé vidí, na které akce jdeš."

/**
 * /profil/pratele „Lidé, které znám“ (Figma B-09, B-09a, B-09b and desktops, #307): the chips
 * Přátelé · n / Žádosti · n (every request waiting, received and sent, QA-10), each in the URL. Without `?tab` the
 * page picks once (`initialFriendsTab`), so a request answered here doesn't move the user. The
 * friends by name with a search that filters in the browser; the rows lead to the profiles,
 * where a friend is removed. With no friends yet the ways to some (#474): Najdi parťáka and
 * the invite, both from other features, so the route passes them in (`emptyFriendsActions`).
 */
export function FriendsPage({
  viewerId,
  urlTab,
  onTabChange,
  emptyFriendsActions,
  onRequestDecided,
}: {
  viewerId: string
  urlTab: FriendsTab | undefined
  onTabChange: (tab: FriendsTab) => void
  /** The buttons under the empty friends: „Najdi parťáka“ (or „Doplnit profil“), „Poslat pozvánku“. */
  emptyFriendsActions?: ReactNode
  /** After a request is accepted, rejected or cancelled: the route refreshes the bell (#430). */
  onRequestDecided?: () => Promise<unknown>
}) {
  const query = useQuery(friendListsQueryOptions(viewerId))
  const lists = query.data
  const [picked, setPicked] = useState<FriendsTab>()
  // React's „storing information from previous renders“: picked once, when the lists first come
  if (picked === undefined && lists) setPicked(initialFriendsTab(lists))
  const tab = urlTab ?? picked

  return (
    <>
      <Seo title="Lidé, které znám" />
      <PageBand
        title="Lidé, které znám"
        description="Přátelé a žádosti o přátelství."
        // without history back to the tab Přátelé, where the page is reached from (N46)
        back={{
          to: ROUTES.profile,
          search: { zalozka: "pratele" },
          fallbackLabel: "Můj profil",
          label: "Můj profil",
        }}
        // a page under the profile: on a phone one bar with the arrow and the title (Header/Sub)
        isCompactOnMobile
      />
      <div className={cn(PAGE_WITH_NAV, "gap-5")}>
        {query.error ? (
          <FriendsError onRetry={() => void query.refetch()} />
        ) : !lists || !tab ? (
          <FriendsLoading />
        ) : (
          <Tabs
            value={tab}
            onValueChange={(value) => onTabChange(value === "zadosti" ? "zadosti" : "pratele")}
            className="gap-5"
          >
            <ChipTabs aria-label="Lidé, které znám">
              <ChipTabsItem
                value="pratele"
                count={lists.friends.length}
              >
                Přátelé
              </ChipTabsItem>
              <ChipTabsItem
                value="zadosti"
                count={pendingRequestCount(lists)}
              >
                Žádosti
              </ChipTabsItem>
            </ChipTabs>
            <TabsContent value="pratele">
              <Friends
                friends={lists.friends}
                emptyActions={emptyFriendsActions}
              />
            </TabsContent>
            <TabsContent value="zadosti">
              <Requests
                lists={lists}
                onDecided={onRequestDecided}
              />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </>
  )
}

function Friends({
  friends,
  emptyActions,
}: {
  friends: FriendLists["friends"]
  emptyActions?: ReactNode
}) {
  const [text, setText] = useState("")
  if (friends.length === 0) return <NoFriends actions={emptyActions} />
  const found = friends.filter((person) => matchesName(person, text))
  return (
    <div className="flex flex-col gap-4">
      <div
        role="search"
        className="relative w-full md:max-w-105"
      >
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Hledat mezi přáteli"
          placeholder="Jméno"
          maxLength={100}
          // 16 px on phones, or iOS zooms in
          className="pl-9 text-base md:text-sm"
        />
      </div>
      {found.length === 0 ? (
        <Empty>Nikoho takového mezi přáteli nemáš. Přátele si přidáš na jejich profilu.</Empty>
      ) : (
        <ul
          aria-label="Přátelé"
          className={ROWS}
        >
          {found.map((person) => (
            <FriendRow
              key={person.id}
              person={person}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function Requests({
  lists,
  onDecided,
}: {
  lists: FriendLists
  onDecided?: () => Promise<unknown>
}) {
  if (pendingRequestCount(lists) === 0) {
    return <Empty>Žádné žádosti o přátelství.</Empty>
  }
  return (
    <div className="flex flex-col gap-6">
      {lists.incoming.length > 0 ? (
        <RequestSection title={`Příchozí (${lists.incoming.length})`}>
          {lists.incoming.map((request) => (
            <FriendRequestRow
              key={request.person.id}
              request={request}
              direction="incoming"
              onDecided={onDecided}
            />
          ))}
        </RequestSection>
      ) : null}
      {lists.outgoing.length > 0 ? (
        <RequestSection title={`Odeslané (${lists.outgoing.length})`}>
          {lists.outgoing.map((request) => (
            <FriendRequestRow
              key={request.person.id}
              request={request}
              direction="outgoing"
              onDecided={onDecided}
            />
          ))}
        </RequestSection>
      ) : null}
    </div>
  )
}

function RequestSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-1"
    >
      <h2
        id={headingId}
        className="text-body font-semibold"
      >
        {title}
      </h2>
      <ul className={ROWS}>{children}</ul>
    </section>
  )
}

/**
 * No friends yet (#474, NN/g: an empty state says what will be here and leads to the task): a
 * block on the page, not a card, with the ways to find some. The warning from the profile's
 * invite goes along, as the link lets whoever opens it see where one goes.
 */
function NoFriends({ actions }: { actions?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-body">{NO_FRIENDS_YET}</p>
      {actions ? (
        <>
          <div className="flex flex-wrap gap-3">{actions}</div>
          <p className="text-caption text-muted-foreground">{INVITE_WARNING}</p>
        </>
      ) : null}
    </div>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}

function FriendsLoading() {
  return (
    <div
      role="status"
      aria-label="Načítám lidi, které znáš"
      className="flex flex-col gap-3"
    >
      <Skeleton className="h-9 w-48" />
      {[0, 1, 2].map((i) => (
        <Skeleton
          key={i}
          className="h-14"
        />
      ))}
    </div>
  )
}

export function FriendsError({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>Lidi, které znáš, se nepodařilo načíst</AlertTitle>
      <AlertDescription className="flex items-center justify-between gap-3">
        <span>Zkontroluj připojení a zkus to znovu.</span>
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
        >
          <RefreshCw className="size-4" />
          Zkusit znovu
        </Button>
      </AlertDescription>
    </Alert>
  )
}
