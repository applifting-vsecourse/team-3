import { useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"

import { ROUTES } from "@/app/routes"
import { ChipTabs, ChipTabsItem } from "@/components/FilterChip/ChipTabs"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import { friendListsQueryOptions } from "@/features/friends/api/friendsQueryOptions"
import { FriendsError } from "@/features/friends/components/FriendsError"
import {
  initialFriendsTab,
  pendingRequestCount,
  type FriendsTab,
} from "@/features/friends/lib/friends"

import { FriendRequests } from "./FriendRequests"
import { FriendsList } from "./FriendsList"
import { FriendsLoading } from "./FriendsLoading"
import { FRIENDS_CRUMBS } from "./profileCrumbs"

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
        breadcrumbs={FRIENDS_CRUMBS}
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
              <FriendsList
                friends={lists.friends}
                emptyActions={emptyFriendsActions}
              />
            </TabsContent>
            <TabsContent value="zadosti">
              <FriendRequests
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
