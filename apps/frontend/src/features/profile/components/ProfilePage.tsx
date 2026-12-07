import type { ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { Pencil, Settings2 } from "lucide-react"

import { ROUTES } from "@/app/routes"
import { ActivityTag } from "@/components/ActivityTag/ActivityTag"
import { PageBand } from "@/components/PageBand/PageBand"
import { Seo } from "@/components/Seo"
import { Button } from "@/components/ui/button"
import { PAGE } from "@/lib/pageLayout"
import { ratingRolesLabel } from "@/lib/ratingSummary"
import { cn } from "@/lib/utils"

import {
  profileOverviewQueryOptions,
  profileQueryOptions,
} from "@/features/profile/api/profileQueryOptions"
import type { ProfileOverviewData, SelfProfile } from "@/features/profile/api/profileSchemas"

import { ProfileAvatar } from "./ProfileAvatar"
import { RatingsSection, type RenderRatingReport } from "./ProfileOverview"
import { ProfileError, ProfileLoading } from "./ProfileState"

/**
 * /profil (Figma B-05, B-05d): who I am and whom I know — the band, then the people I know
 * (#307) and my ratings. What I do (my events, my groups, the history) is in Moje (#367).
 * Editing is on /profil/upravit, the account on /profil/nastaveni (Verča 5. 12.).
 */
export function ProfilePage({
  viewerId,
  peopleContent,
  bandActions,
  renderRatingReport,
}: {
  viewerId: string
  /** „Lidé, které znám“, from the friends feature (the route puts it in, #307). */
  peopleContent?: ReactNode
  /** Buttons in the band under the interests: „Pozvi kamaráda“ (#554), from the invites feature. */
  bandActions?: ReactNode
  /** „Nahlásit“ under a comment about me (#67), from the reports feature (the route puts it in). */
  renderRatingReport?: RenderRatingReport
}) {
  const profile = useQuery(profileQueryOptions(viewerId))
  const overview = useQuery(profileOverviewQueryOptions(viewerId))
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
          <div className={cn(PAGE, "pb-24")}>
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
          <div className={cn(PAGE, "pb-24")}>
            <ProfileLoading />
          </div>
        </>
      ) : (
        <>
          <ProfileBand
            profile={profile.data}
            overview={overview.data}
            actions={bandActions}
          />
          <div className={cn(PAGE, "gap-12 pb-24")}>
            {profile.data.bio ? (
              <section
                aria-labelledby="profile-about"
                className="space-y-2"
              >
                <h2
                  id="profile-about"
                  className="type-feature"
                >
                  O mně
                </h2>
                <p className="max-w-2xl break-words whitespace-pre-wrap">{profile.data.bio}</p>
              </section>
            ) : null}
            {peopleContent}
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
          </div>
        </>
      )}
    </>
  )
}

/**
 * The page band (DESIGN.md › Layout): avatar, name as the H1, home locality and the ratings as
 * a participant and as an organizer, interests, and „Upravit profil“ as the page's main action.
 * Under the interests the profile's other buttons (`actions`): „Pozvi kamaráda“ (#554), visible
 * on a phone too.
 */
function ProfileBand({
  profile,
  overview,
  actions,
}: {
  profile: SelfProfile
  overview: ProfileOverviewData
  actions?: ReactNode
}) {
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
      // the ratings by role, as the public profile says them (#528)
      description={`${profile.homeLocality?.name ?? "Bez domovské lokality"} · ${ratingRolesLabel({ participant: overview.participantSummary, organizer: overview.organizerSummary })}`}
      action={<ProfileActions />}
    >
      <p className="text-on-hero-muted">{profile.name}</p>
      {profile.interests.length ? (
        <ul
          aria-label="Zájmy"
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
      ) : null}
      {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
    </PageBand>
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
        // a phone has only the pencil beside the name; the label stays the link's name
        className="size-11 px-0 md:w-auto md:px-4"
      >
        <Link to={ROUTES.editProfile}>
          <Pencil />
          <span className="max-md:sr-only">Upravit profil</span>
        </Link>
      </Button>
    </div>
  )
}
