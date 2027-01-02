import { useId } from "react"

import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"

import type { PublicProfile } from "@/features/users/api/publicProfile"
import {
  acceptingMeans,
  commonNumbers,
  organizedEventsLabel,
  sharedInterests,
} from "@/features/users/lib/friendRequest"

import { CommonNumbers } from "./CommonNumbers"
import { RatingSummaryLine } from "./RatingSummaryLine"
import { RequestButtons, type RequestDecision } from "./RequestButtons"
import { SharedInterests } from "./SharedInterests"

type FriendRequestCardProps = {
  profile: PublicProfile
  /** The one who decides: their photo and interests; undefined when their profile didn't load. */
  viewer?: { nickname: string; photoKey: string | null; interests: { id: string }[] }
  decision: RequestDecision
}

/**
 * Their friendship request waits for me (Figma: Profil/Žádost o přátelství): who it is, what we
 * have in common and what accepting changes, right above the buttons. On a phone one column, on
 * desktop who on the left and the decision on the right. The two columns are `contents` on a
 * phone, so there the numbers can stand above the shared interests.
 */
export function FriendRequestCard({ profile, viewer, decision }: FriendRequestCardProps) {
  const titleId = useId()
  const shared = sharedInterests(profile.interests, viewer?.interests ?? [])
  const organized = organizedEventsLabel(profile.organizedEvents.length)
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-5 rounded-2xl border border-card-border bg-card p-5 text-card-foreground lg:flex-row lg:gap-10 lg:p-6"
    >
      <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-3">
        <div className="order-1 flex flex-col gap-2 lg:gap-3">
          <div className="flex items-center gap-4">
            {/* on a phone their avatar is right above the card, in the band */}
            <div className="hidden shrink-0 lg:flex">
              <PersonAvatar
                name={profile.nickname}
                photoKey={profile.photoKey}
                className="data-[size=lg]:size-14"
              />
              {viewer ? (
                <PersonAvatar
                  name={viewer.nickname}
                  photoKey={viewer.photoKey}
                  className="-ml-2.5 ring-3 ring-card data-[size=lg]:size-14"
                />
              ) : null}
            </div>
            <div className="flex min-w-0 flex-col gap-2 lg:gap-1">
              <h2
                id={titleId}
                className="type-window-title wrap-anywhere"
              >
                {profile.nickname} si tě chce přidat do{"\u00a0"}přátel
              </h2>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <RatingSummaryLine value={profile.participantSummary} />
                {organized ? (
                  <span className="text-sm text-muted-foreground">{organized}</span>
                ) : null}
              </div>
            </div>
          </div>
          {profile.bio ? (
            <p className="line-clamp-2 wrap-anywhere">„{profile.bio.trim()}“</p>
          ) : null}
        </div>
        <SharedInterests
          interests={shared}
          className="order-3"
        />
      </div>
      <div className="contents lg:flex lg:w-100 lg:shrink-0 lg:flex-col lg:gap-4">
        <CommonNumbers
          numbers={commonNumbers(profile, shared.length)}
          className="order-2"
        />
        <div className="order-4 flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            {acceptingMeans(profile.fullName !== null)}
          </p>
          <RequestButtons decision={decision} />
        </div>
      </div>
    </section>
  )
}
