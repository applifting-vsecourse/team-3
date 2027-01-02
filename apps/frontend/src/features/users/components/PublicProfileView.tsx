import { useState, type ReactNode } from "react"

import { Tabs, TabsContent } from "@/components/ui/tabs"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import {
  type PublicOrganizedEvent,
  type PublicProfile,
  type PublicUpcomingEvent,
} from "@/features/users/api/publicProfile"

import { PublicAbout } from "./PublicAbout"
import { PublicEvents } from "./PublicEvents"
import { PublicProfileBand } from "./PublicProfileBand"
import { PublicProfileError } from "./PublicProfileError"
import { PublicProfileLoading } from "./PublicProfileLoading"
import { PublicProfileState } from "./PublicProfileState"
import { PublicRatings } from "./PublicRatings"

type PublicTab = "o-mne" | "akce" | "hodnoceni"

/**
 * /uzivatele/:userId (#179, N46): who someone is in the band — the name, between friends the
 * friendship's icon beside it (`bandAction`) — and three tabs on its edge: O mně (what they
 * wrote, their interests), Akce (Kam jde; the visited and the organised events, two columns on
 * desktop) and Hodnocení (as a participant and as an organizer). A friendship request that waits
 * for the viewer is a card on top of every tab.
 */
export function PublicProfileView({
  profile,
  isLoading,
  isNotFound,
  error,
  onRetry,
  renderOrganizedEvent,
  blockAction,
  bandAction,
  friendRequest,
  renderUpcomingEvent,
  inviteWall,
  report,
  renderRatingReport,
}: {
  profile?: PublicProfile
  isLoading?: boolean
  isNotFound?: boolean
  error?: Error
  onRetry: () => void
  /** A past event as its card — organised, or visited (#64) — from the events feature (the route puts it in). */
  renderOrganizedEvent: (event: PublicOrganizedEvent) => ReactNode
  /** The superadmin's „Zablokovat uživatele“ (#68), on top of every tab; the route decides. */
  blockAction?: ReactNode
  /** Beside the name in the band: the friendship's icon with its menu (N46), from the friends feature. */
  bandAction?: ReactNode
  /** Their request that waits for the viewer, on top of every tab; the route decides. */
  friendRequest?: ReactNode
  /** An event of Kam jde as its card, from the events feature. */
  renderUpcomingEvent: (event: PublicUpcomingEvent) => ReactNode
  /**
   * A visitor who came through this person's invite (#554): the blurred „Kam jde“ with the way
   * to sign up, from the invites feature. It sits at the top of every tab (on a phone right
   * under the band), and Kam jde below then isn't repeated.
   */
  inviteWall?: ReactNode
  /**
   * „Nahlásit uživatele“ (#542): quiet, at the bottom of every tab; the route decides who gets
   * it, and puts it in the friendship's menu instead whenever that has one (N46).
   */
  report?: ReactNode
  /** „Nahlásit“ under a rating's comment (#67), from the reports feature; the route decides. */
  renderRatingReport?: (rating: PublicProfile["participantRatings"][number]) => ReactNode
}) {
  const [tab, setTab] = useState<PublicTab>("o-mne")
  if (isNotFound) {
    return (
      <PublicProfileState title="Profil nenalezen">
        <p className="text-muted-foreground">
          Profil není dostupný. Zkus se vrátit na přehled akcí.
        </p>
      </PublicProfileState>
    )
  }
  if (isLoading) {
    return <PublicProfileLoading />
  }
  // A failed refresh must not keep moderated ratings or a removed account on screen.
  if (error || !profile) {
    return <PublicProfileError onRetry={onRetry} />
  }

  // what stands on top of whichever tab is open
  const notice = (
    <>
      {friendRequest}
      {inviteWall ?? (blockAction ? <div className="lg:max-w-105">{blockAction}</div> : null)}
    </>
  )
  const tabPanel = cn(PAGE_WITH_NAV, "gap-12")

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value === "akce" || value === "hodnoceni" ? value : "o-mne")}
      className="gap-0"
    >
      <PublicProfileBand
        profile={profile}
        action={bandAction}
      />
      <TabsContent
        value="o-mne"
        className={tabPanel}
      >
        {notice}
        <PublicAbout profile={profile} />
        {report}
      </TabsContent>
      <TabsContent
        value="akce"
        className={tabPanel}
      >
        {notice}
        <PublicEvents
          profile={profile}
          hasUpcoming={!inviteWall}
          renderUpcomingEvent={renderUpcomingEvent}
          renderOrganizedEvent={renderOrganizedEvent}
        />
        {report}
      </TabsContent>
      <TabsContent
        value="hodnoceni"
        className={tabPanel}
      >
        {notice}
        <PublicRatings
          profile={profile}
          renderRatingReport={renderRatingReport}
        />
        {report}
      </TabsContent>
    </Tabs>
  )
}
