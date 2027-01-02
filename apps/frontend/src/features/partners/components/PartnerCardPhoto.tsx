import { useState } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PersonAvatar } from "@/components/PersonAvatar/PersonAvatar"
import { photoOf } from "@/lib/image"
import { cn } from "@/lib/utils"

import type { Partner } from "@/features/partners/api/partnersSchemas"
import { DECK_PHOTO } from "@/features/partners/lib/deckLayout"
import { cardPhotoSlug, distanceLabel } from "@/features/partners/lib/partnerDeck"

/** A deck card's photo (its left side on a wide screen), over it the name and how far they are. */
export function PartnerCardPhoto({
  partner,
  nameId,
  isInteractive,
}: {
  partner: Partner
  nameId?: string
  isInteractive: boolean
}) {
  const [failedKey, setFailedKey] = useState<string>()
  const portraitKey = partner.photoKey !== failedKey ? partner.photoKey : null
  const photo = photoOf({ activity: { slug: cardPhotoSlug(partner) }, imageKey: portraitKey })
  return (
    <div
      className={cn(
        "relative isolate flex flex-col justify-end gap-1 bg-hero p-5 text-on-hero lg:col-start-1 lg:row-span-full lg:p-6",
        DECK_PHOTO,
      )}
    >
      {photo ? (
        <img
          src={photo.src}
          srcSet={photo.srcSet}
          // the deck is a phone's width, at most 400 px; beside the reasons a bit wider
          sizes="(min-width: 64rem) 560px, (min-width: 27rem) 400px, 100vw"
          alt=""
          draggable={false}
          decoding="async"
          // a face is in the upper part of a portrait, and the name lies over the lower one
          className={cn(
            "pointer-events-none absolute inset-0 -z-10 size-full object-cover select-none",
            portraitKey && "object-[50%_25%]",
          )}
          onError={() => {
            if (portraitKey) setFailedKey(portraitKey)
          }}
        />
      ) : null}
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 -z-10 bg-linear-to-t from-foreground",
          // dark under the name only: the face above it stays bright
          portraitKey ? "via-foreground/30 to-transparent" : "via-foreground/40 to-foreground/10",
        )}
      />
      {portraitKey ? null : (
        <PersonAvatar
          name={partner.nickname}
          // PersonAvatar is size="lg": only a data-[size=lg] size wins over its 40 px
          className="absolute right-5 bottom-5 data-[size=lg]:size-12 lg:right-6 lg:bottom-6"
        />
      )}
      {partner.hasRequestedMe ? (
        <span className="w-fit rounded-full border border-control-border bg-badge-neutral px-2 py-0.5 text-xs font-semibold text-badge-neutral-foreground">
          Posílá ti žádost
        </span>
      ) : null}
      <h3
        id={nameId}
        className={cn("min-w-0 type-feature wrap-anywhere", !portraitKey && "pr-16")}
      >
        {isInteractive ? (
          <Link
            to={ROUTES.userProfile}
            params={{ userId: partner.id }}
            draggable={false}
            className="rounded-sm underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-on-hero focus-visible:outline-none"
          >
            {partner.nickname}
          </Link>
        ) : (
          partner.nickname
        )}
      </h3>
      <p className="text-sm text-on-hero-muted">{distanceLabel(partner.distanceBandKm)}</p>
    </div>
  )
}
