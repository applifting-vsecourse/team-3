import { createFileRoute } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { ChipTabs, ChipTabsItem } from "@/components/FilterChip/ChipTabs"
import { Tabs, TabsContent } from "@/components/ui/tabs"

import { useSession } from "@/features/auth/hooks/useSession"
import { RATING_WINDOW_DAYS } from "@/features/events/api/ratingSchemas"
import { AttendingEvents } from "@/features/events/components/my/AttendingEvents"
import { MyEventsLoading } from "@/features/events/components/my/MyEventsLoading"
import { OrganizingEvents } from "@/features/events/components/my/OrganizingEvents"
import { PastEvents } from "@/features/events/components/my/PastEvents"
import { SavedEvents } from "@/features/events/components/my/SavedEvents"
import {
  useAttendingEvents,
  useMyEventsTab,
  useOrganizingEvents,
  usePastEvents,
  useSavedEvents,
} from "@/features/events/hooks/useMyEvents"
import {
  myEventsSearchSchema,
  organizingLine,
  type MyEventsTabName,
} from "@/features/events/lib/myEvents"
import { useMyGroups } from "@/features/groups/hooks/useMyGroups"
import { requestsInGroups } from "@/features/groups/lib/myGroups"

import { attentionRows, canUsePromotionTip } from "./-moje/attentionRows"
import { MyPage } from "./-moje/MyPage"
import { OrganizerAttention } from "./-moje/OrganizerAttention"

export const Route = createFileRoute("/_ProtectedPages/moje/akce")({
  component: MyEventsPage,
  validateSearch: myEventsSearchSchema,
})

const TABS: readonly MyEventsTabName[] = ["prihlasen", "poradam", "probehle", "ulozene"]

/** The band's line in Přihlášen: only what the tab holds — going, waiting for approval and
 * waiting for a place (#547). The nearest event isn't here any more (standup 1. 12., #596): its
 * place will be a section of its own on the home page, „Tvoje nejbližší akce“ (N42, #599 —
 * not merged yet). */
const ATTENDING_LINE = "Akce, kam jdeš, kde čekáš na schválení nebo na místo."

/** The band's line on Proběhlé: what the tab holds and what to do there – for a participant
 * (the event) and an organizer (the participants, #436) alike. */
const PAST_LINE = `Akce, které už proběhly. Hodnotit můžeš do ${RATING_WINDOW_DAYS} dnů od konce.`

/** Uložené (PO-07, #546): a bookmark is no promise – the line says so. */
const SAVED_LINE = "Akce uložené na později, od nejbližší. Místo tím nezabíráš."

/**
 * Moje › Akce (Figma C-01, C-02, C-06 and their desktops; B-035, #44, #304, #367): the chips
 * Přihlášen, Pořádám and Proběhlé. Pořádám has the events of the groups I run too (#70);
 * Proběhlé is the history that used to be on the profile (#367: the profile is who I am and whom
 * I know, Moje what I do).
 */
function MyEventsPage() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { user } = useSession()
  const viewerId = user?.id ?? ""
  // for the counts on the chips; the same queries fill the chips themselves
  const attending = useAttendingEvents(viewerId)
  const organizing = useOrganizingEvents(viewerId)
  // the events I go to, without the cancelled ones (the count in Figma C-01)
  const attendingCount =
    attending.sections &&
    attending.sections.pending.length +
      attending.sections.approved.length +
      // „Čekám na místo“ is listed there too: the chip counts what it lists (QA-A241)
      attending.sections.waitlisted.length
  // the upcoming ones, as in Přihlášen (Figma C-02: Nadcházející)
  const organizingCount = organizing.sections?.upcoming.length
  // all of the history, cancelled events too: the chip counts what it lists (Figma C-06)
  const pastCount = usePastEvents(viewerId).events?.length
  // the groups I run, for their requests in „Vyžaduje pozornost“ (#536); Moje › Skupiny's query,
  // so it is usually cached. Until it answers the block waits, so it doesn't jump; if it fails,
  // the events' rows are still worth showing.
  const myGroups = useMyGroups(viewerId)
  const settledEvents = myGroups.isPending ? [] : (organizing.events ?? [])
  const attention = myGroups.isPending ? [] : attentionRows(settledEvents, myGroups.groups ?? [])
  // every saved event, past and cancelled ones too (PO-07, #546; #80, Figma C-08)
  const savedCount = useSavedEvents(viewerId).events?.length
  // ?tab, else Pořádám when requests wait or there is only something to run (#188)
  const tab = useMyEventsTab(search.tab, attending, organizing)

  return (
    <MyPage
      section="akce"
      // Figma C-01d, C-02d: what the tab holds, in Pořádám with the requests waiting
      description={
        tab === "poradam"
          ? organizingLine(organizing.events)
          : tab === "prihlasen"
            ? ATTENDING_LINE
            : tab === "probehle"
              ? // PO 26. 11.: under „Moje“ there is always a line, Proběhlé too
                PAST_LINE
              : tab === "ulozene"
                ? SAVED_LINE
                : // keeps the line's height while the chip is picked
                  " "
      }
      create={{ label: "Založit akci", to: ROUTES.newEvent }}
      groupRequests={requestsInGroups(myGroups.groups ?? [])}
    >
      <Tabs
        // none selected while the chip is being picked
        value={tab ?? ""}
        // replace: switching chips shouldn't fill the back button. The chip chosen goes to the
        // URL, so it stays whatever the requests do and a reload keeps it.
        onValueChange={(value) =>
          void navigate({
            search: { tab: TABS.find((name) => name === value) ?? "prihlasen" },
            replace: true,
          })
        }
        className="gap-5"
      >
        <ChipTabs aria-label="Moje akce">
          <ChipTabsItem
            value="prihlasen"
            count={attendingCount}
          >
            Přihlášen
          </ChipTabsItem>
          <ChipTabsItem
            value="poradam"
            count={organizingCount}
          >
            Pořádám
          </ChipTabsItem>
          <ChipTabsItem
            value="probehle"
            count={pastCount}
          >
            Proběhlé
          </ChipTabsItem>
          <ChipTabsItem
            value="ulozene"
            count={savedCount}
          >
            Uložené
          </ChipTabsItem>
        </ChipTabs>
        {user && tab === undefined ? (
          <MyEventsLoading />
        ) : user ? (
          <>
            <TabsContent value="prihlasen">
              <AttendingEvents viewerId={user.id} />
            </TabsContent>
            <TabsContent value="poradam">
              <OrganizingEvents
                viewerId={user.id}
                attention={
                  <OrganizerAttention
                    rows={attention}
                    hasPromotionTip={canUsePromotionTip(settledEvents, user.id)}
                  />
                }
              />
            </TabsContent>
            <TabsContent value="probehle">
              <PastEvents viewerId={user.id} />
            </TabsContent>
            <TabsContent value="ulozene">
              <SavedEvents viewerId={user.id} />
            </TabsContent>
          </>
        ) : null}
      </Tabs>
    </MyPage>
  )
}
