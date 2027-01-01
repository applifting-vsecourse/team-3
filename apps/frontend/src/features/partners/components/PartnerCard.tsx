import { CalendarCheck, Check, Users } from "lucide-react"

import { mutualFriendsLabel, sharedEventsLabel } from "@/lib/commonGround"

import type { Partner } from "@/features/partners/api/partnersSchemas"
import { PartnerCardPhoto } from "@/features/partners/components/PartnerCardPhoto"
import { PartnerChipGroup } from "@/features/partners/components/PartnerChipGroup"
import { CHIPS_SHOWN } from "@/features/partners/lib/partnerDeck"

/**
 * One person in the deck (#84, brief › Obsah karty): a card in a list, so a border and no
 * shadow at rest. The photo is the person's own, when they show it to everyone; without one it is
 * an activity in common — the onboarding's photo cards — picked by the person's id, so two
 * volleyball players don't look alike, with the initials beside the name. On it the name, which
 * leads to their public profile, and the distance band; under it how many past events we were at
 * together and how many friends we share (counts only), then what we both like.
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
  // „Oba vás baví“ first, all of them up to five; the quiet rest after, then „+2“
  const shared = partner.sharedInterests.slice(0, CHIPS_SHOWN)
  const others = partner.otherInterests.slice(0, Math.max(0, CHIPS_SHOWN - shared.length))
  const hidden =
    partner.sharedInterests.length + partner.otherInterests.length - shared.length - others.length
  return (
    <article
      aria-labelledby={nameId}
      className="flex flex-col overflow-hidden rounded-2xl border border-card-border bg-card"
    >
      <PartnerCardPhoto
        partner={partner}
        nameId={nameId}
        isInteractive={isInteractive}
      />
      <div className="flex flex-col gap-3 p-5">
        {/* the deck's first sort key on top, as „N mutual friends“ leads a Facebook suggestion;
            only how many, never which events (PO 29. 11.) */}
        {partner.sharedEventsCount > 0 ? (
          <p className="flex items-center gap-2 text-sm font-semibold">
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
        <PartnerChipGroup title="Oba vás baví">
          {shared.map((chip) => (
            <li
              key={chip.id}
              className="inline-flex items-center gap-1 rounded-full border border-tile-border bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground"
            >
              <Check
                aria-hidden
                className="size-3.5"
              />
              {chip.name}
            </li>
          ))}
        </PartnerChipGroup>
        {others.length > 0 || hidden > 0 ? (
          <PartnerChipGroup title="Další zájmy">
            {others.map((chip) => (
              <li
                key={chip.id}
                className="inline-flex items-center rounded-full border border-input px-3 py-1 text-xs text-muted-foreground"
              >
                {chip.name}
              </li>
            ))}
            {hidden > 0 ? (
              <li className="inline-flex items-center rounded-full border border-input px-3 py-1 text-xs text-muted-foreground">
                <span aria-hidden>+{hidden}</span>
                <span className="sr-only">a další {hidden}</span>
              </li>
            ) : null}
          </PartnerChipGroup>
        ) : null}
      </div>
    </article>
  )
}
