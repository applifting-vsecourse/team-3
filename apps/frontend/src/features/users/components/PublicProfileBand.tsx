import type { ReactNode } from "react"
import { Users } from "lucide-react"

import { BandTabs, BandTabsItem } from "@/components/PageBand/BandTabs"
import { PageBand } from "@/components/PageBand/PageBand"
import { commonGroundLine } from "@/lib/commonGround"

import type { PublicProfile } from "@/features/users/api/publicProfile"
import { PROFILE_BACK } from "@/features/users/lib/profileBack"

import { BandAvatar } from "./BandAvatar"

/** Who it is, what the viewer has in common with them and the three tabs; inside `Tabs`. */
export function PublicProfileBand({
  profile,
  action,
}: {
  profile: PublicProfile
  action?: ReactNode
}) {
  const fullName =
    profile.fullName && profile.fullName !== profile.nickname ? profile.fullName : null
  // while their request waits, the card under the band says it, in big numbers
  const commonGround =
    profile.friendship === "incoming"
      ? null
      : commonGroundLine(profile.mutualFriendsCount, profile.sharedEventsCount)
  return (
    <PageBand
      title={<span className="break-words">{profile.nickname}</span>}
      back={PROFILE_BACK}
      // the photo when the person shows it to this viewer (#64), else the initials as on /profil
      leading={
        <BandAvatar
          name={profile.nickname}
          photoKey={profile.photoKey}
        />
      }
      // the full name only when the API sends it, i.e. the viewer is close to the person, and
      // not twice when the nickname is the full name (as /profil); under it what the viewer has
      // in common with them, nothing when nothing
      description={
        fullName || commonGround ? (
          <>
            {fullName ? <span className="block">{fullName}</span> : null}
            {commonGround ? (
              <span className="flex items-center gap-2">
                <Users
                  aria-hidden
                  className="size-4 shrink-0"
                />
                {commonGround}
              </span>
            ) : null}
          </>
        ) : undefined
      }
      action={action}
      tabs={
        <BandTabs aria-label="Profil">
          <BandTabsItem value="o-mne">O mně</BandTabsItem>
          <BandTabsItem value="akce">Akce</BandTabsItem>
          <BandTabsItem value="hodnoceni">Hodnocení</BandTabsItem>
        </BandTabs>
      }
    />
  )
}
