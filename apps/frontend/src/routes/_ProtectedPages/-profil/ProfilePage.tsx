import { useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Pencil, Settings2 } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ActivityTag } from "@/components/ActivityTag/ActivityTag"
import { BandTabs, BandTabsItem } from "@/components/PageBand/BandTabs"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import {
  profileOverviewQueryOptions,
  profileQueryOptions,
} from "@/features/profile/api/profileQueryOptions"
import type { SelfProfile } from "@/features/profile/api/profileSchemas"
import { HighlightedTitle } from "@/features/profile/components/HighlightedTitle"
import { ProfileAvatar } from "@/features/profile/components/ProfileAvatar"
import { ProfileError, ProfileLoading } from "@/features/profile/components/ProfileState"
import {
  RatingsSection,
  type RenderRatingReport,
} from "@/features/profile/components/RatingsSection"
import type { ProfileTab } from "@/features/profile/lib/profileTabs"

/**
 * /profil (Figma B-05, B-05d, N46): who I am and whom I know — the band with three tabs on its
 * edge: O mně (what I wrote, my interests), Přátelé (the people I know, #307) and Hodnocení. What
 * I do (my events, my groups, the history) is in Moje (#367). Editing is on /profil/upravit, the
 * account on /profil/nastaveni (Verča 5. 12.).
 */
export function ProfilePage({
  viewerId,
  tab,
  onTabChange,
  friendsCount,
  peopleContent,
  aboutContent,
  renderRatingReport,
}: {
  viewerId: string
  /** The open tab, from the URL (the route's); without it the page keeps its own, O mně first. */
  tab?: ProfileTab
  onTabChange?: (tab: ProfileTab) => void
  /** How many friends, in the tab's pill; left out while it is not known. */
  friendsCount?: number
  /** „Lidé, které znám“, the tab Přátelé, from the friends feature (the route puts it in, #307). */
  peopleContent?: ReactNode
  /** Under the interests in O mně: the plan (#354), from the premium feature. */
  aboutContent?: ReactNode
  /** „Nahlásit“ under a comment about me (#67), from the reports feature (the route puts it in). */
  renderRatingReport?: RenderRatingReport
}) {
  const profile = useQuery(profileQueryOptions(viewerId))
  const overview = useQuery(profileOverviewQueryOptions(viewerId))
  const [ownTab, setOwnTab] = useState<ProfileTab>("o-mne")
  const current = tab ?? ownTab
  const changeTab = onTabChange ?? setOwnTab
  const error = profile.error ?? overview.error
  return (
    <>
      <Seo title="Můj profil" />
      {error ? (
        <>
          <PageBand
            title="Můj profil"
            action={<ProfileActions />}
          />
          <div className={PAGE_WITH_NAV}>
            <ProfileError
              retry={() => {
                if (profile.error) void profile.refetch()
                if (overview.error) void overview.refetch()
              }}
            />
          </div>
        </>
      ) : !profile.data || !overview.data ? (
        <>
          <PageBand
            title="Můj profil"
            action={<ProfileActions />}
          />
          <div className={PAGE_WITH_NAV}>
            <ProfileLoading />
          </div>
        </>
      ) : (
        <Tabs
          value={current}
          onValueChange={(value) =>
            changeTab(value === "pratele" || value === "hodnoceni" ? value : "o-mne")
          }
          className="gap-0"
        >
          <ProfileBand
            profile={profile.data}
            friendsCount={friendsCount}
          />
          {/* the same space under the tabs everywhere: 24 px, 32 px on desktop (PAGE, N46) */}
          <TabsContent
            value="o-mne"
            className={cn(PAGE_WITH_NAV, "gap-8")}
          >
            <About profile={profile.data} />
            {aboutContent}
          </TabsContent>
          <TabsContent
            value="pratele"
            className={cn(PAGE_WITH_NAV, "gap-12")}
          >
            {peopleContent}
          </TabsContent>
          <TabsContent
            value="hodnoceni"
            className={PAGE_WITH_NAV}
          >
            <RatingsSection
              participant={{
                ratings: overview.data.participantRatings,
                summary: overview.data.participantSummary,
              }}
              organizer={{
                ratings: overview.data.organizerRatings,
                summary: overview.data.organizerSummary,
              }}
              renderReport={renderRatingReport}
            />
          </TabsContent>
        </Tabs>
      )}
    </>
  )
}

/**
 * O mně (N46): what I wrote about myself, then my interests — out of the band, which keeps only
 * who I am and where.
 */
function About({ profile }: { profile: SelfProfile }) {
  return (
    <section
      aria-labelledby="profile-about"
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col gap-2">
        <h2
          id="profile-about"
          className="type-feature"
        >
          <HighlightedTitle
            before="O"
            keyword="mně"
          />
        </h2>
        {profile.bio ? (
          <p className="max-w-2xl break-words whitespace-pre-wrap">{profile.bio}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-3">
        <h3
          id="profile-interests"
          className="text-sm font-semibold"
        >
          Zájmy
        </h3>
        {profile.interests.length ? (
          <ul
            aria-labelledby="profile-interests"
            className="flex flex-wrap gap-2"
          >
            {profile.interests.map((interest) => (
              <li key={interest.id}>
                <ActivityTag
                  name={interest.name}
                  className="border border-tile-border"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Zájmy zatím nejsou vyplněné.</p>
        )}
      </div>
    </section>
  )
}

/**
 * The page band (DESIGN.md › Layout, N46): avatar, name as the H1, the full name and home
 * locality under it, „Upravit profil“ as the page's main action and the tabs on its edge. The
 * interests are in O mně, the ratings in Hodnocení.
 */
function ProfileBand({ profile, friendsCount }: { profile: SelfProfile; friendsCount?: number }) {
  const locality = profile.homeLocality?.name ?? "Bez domovské lokality"
  return (
    <PageBand
      // #346: the nickname, as everyone sees it; the full name under it (the owner is close)
      title={<span className="break-words">{profile.nickname}</span>}
      leading={
        // like the avatar in the header on the band (HeaderMenu)
        <ProfileAvatar
          name={profile.nickname}
          photoKey={profile.photoKey}
          className="size-12 md:size-16"
        />
      }
      // #346: the full name under the nickname, for the owner; not twice when they are the same
      description={profile.name === profile.nickname ? locality : `${profile.name} · ${locality}`}
      tabs={
        <BandTabs aria-label="Můj profil">
          <BandTabsItem value="o-mne">O mně</BandTabsItem>
          <BandTabsItem
            value="pratele"
            count={friendsCount}
          >
            Přátelé
          </BandTabsItem>
          <BandTabsItem value="hodnoceni">Hodnocení</BandTabsItem>
        </BandTabs>
      }
      action={<ProfileActions />}
    />
  )
}

/**
 * Nastavení (the gear, on a phone the only way there) and „Upravit profil“: in the band
 * whether the profile loaded or not, so a failed overview doesn't lock a phone out of
 * Nastavení (QA-A137).
 */
function ProfileActions() {
  return (
    <div className="flex gap-2">
      {/* a phone has no avatar menu: Nastavení is reached from here, as Instagram's gear */}
      <Button
        asChild
        size="lg"
        variant="outline"
        className="size-11 border-on-hero bg-transparent px-0 text-on-hero hover:bg-hero-pattern hover:text-on-hero md:hidden"
      >
        <Link
          to={ROUTES.settings}
          aria-label="Nastavení"
        >
          <Settings2 />
        </Link>
      </Button>
      <Button
        asChild
        size="lg"
        variant="outline"
        // a phone has only the pencil beside the name; the label stays the link's name
        className="size-11 border-on-hero px-0 md:w-auto md:px-4"
      >
        <Link to={ROUTES.editProfile}>
          <Pencil />
          <span className="max-md:sr-only">Upravit profil</span>
        </Link>
      </Button>
    </div>
  )
}
