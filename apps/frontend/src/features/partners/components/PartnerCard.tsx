import { CalendarCheck, Users } from "lucide-react"

import { mutualFriendsLabel, sharedEventsLabel } from "@/lib/commonGround"
import { cn } from "@/lib/utils"

import type { Partner } from "@/features/partners/api/partnersSchemas"
import { PartnerCardInterests } from "@/features/partners/components/PartnerCardInterests"
import { PartnerCardPhoto } from "@/features/partners/components/PartnerCardPhoto"
import { DECK_LAYER } from "@/features/partners/lib/deckLayout"
import { CHIPS_SHOWN } from "@/features/partners/lib/partnerDeck"

/**
 * One person in the deck: a card in a list, so a border and no shadow at rest. The photo with
 * the name and the distance band, then „Proč se k sobě hodíte“: what we both like, how many past
 * events we were at together and how many friends we share (counts only), and the rest of their
 * interests. On a wide screen the photo is on the left and the reasons on the right.
 */
export function PartnerCard({
  partner,
  nameId,
  isInteractive = true,
}: {
  partner: Partner
  nameId?: string
  /** The cards under the top one are only a picture of the deck: no link to reach. */
  isInteractive?: boolean
}) {
  // „Oba vás baví“ first, up to five; the quiet rest after. Each group counts its own „+2“.
  const shared = partner.sharedInterests.slice(0, CHIPS_SHOWN)
  const others = partner.otherInterests.slice(0, Math.max(0, CHIPS_SHOWN - shared.length))
  const hiddenOthers = partner.otherInterests.length - others.length
  return (
    <article
      aria-labelledby={nameId}
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl border border-card-border bg-card",
        DECK_LAYER,
      )}
    >
      <PartnerCardPhoto
        partner={partner}
        nameId={nameId}
        isInteractive={isInteractive}
      />
      <div className="flex flex-col gap-3 p-5 lg:col-start-2 lg:row-start-1 lg:gap-4 lg:p-8">
        <h4 className="type-card-heading">Proč se k sobě hodíte</h4>
        <PartnerCardInterests
          title="Oba vás baví"
          interests={shared}
          isShared
          hiddenCount={partner.sharedInterests.length - shared.length}
        />
        {/* only how many, never which events */}
        {partner.sharedEventsCount > 0 ? (
          <p className="flex items-center gap-2 text-sm">
            <CalendarCheck
              aria-hidden
              className="size-4 shrink-0"
            />
            {sharedEventsLabel(partner.sharedEventsCount)}
          </p>
        ) : null}
        {/* only how many, never who; the API sends null below two */}
        {partner.mutualFriendsCount !== null && partner.mutualFriendsCount >= 2 ? (
          <p className="flex items-center gap-2 text-sm">
            <Users
              aria-hidden
              className="size-4 shrink-0"
            />
            {mutualFriendsLabel(partner.mutualFriendsCount)}
          </p>
        ) : null}
        {partner.otherInterests.length > 0 ? (
          <PartnerCardInterests
            title="Další zájmy"
            interests={others}
            hiddenCount={hiddenOthers}
          />
        ) : null}
      </div>
    </article>
  )
}
