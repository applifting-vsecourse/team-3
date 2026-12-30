import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"

import { ROUTES } from "@/app/routes"
import { HomeSection } from "@/components/HomeSection/HomeSection"
import { PersonRow } from "@/components/PersonRow/PersonRow"
import { Button } from "@/components/ui/button"
import { inSentence } from "@/lib/inSentence"

import { partnerHomeQueryOptions } from "@/features/partners/api/partnersQueryOptions"
import type { Partner } from "@/features/partners/api/partnersSchemas"
import { useHidePartnersHome } from "@/features/partners/hooks/usePartnerActions"
import { distanceLabel } from "@/features/partners/lib/partnerDeck"

export const PARTNERS_HIDDEN_TOAST =
  "Parťáky na úvodní stránce teď skrýváme. Najdeš je dál v profilu."

/** „asi 5 km · Oba vás baví: volejbal, běh“ — the card's band and what we share. */
export const partnerRowLine = (partner: Pick<Partner, "distanceBandKm" | "sharedInterests">) =>
  `${distanceLabel(partner.distanceBandKm)} · Oba vás baví: ${partner.sharedInterests
    .map(({ name }) => inSentence(name))
    .join(", ")}`

/**
 * „Parťáci v okolí“ on the landing page, signed in only (#474, research §2): the first three of
 * the deck as rows, the name leading to the public profile. No „Přidat“ here, no cards, no
 * carousel — deciding belongs to the deck with its limit and „Vrátit“. The API decides whether
 * it shows (`isShown`: the profile complete, visible, 3 people, no visit to /partaci in 7 days,
 * no „Skrýt“ in 30, under 10 friends); otherwise, and on an error, it isn't in the page at all.
 */
export function PartnersNearby({ viewerId }: { viewerId: string }) {
  const query = useQuery(partnerHomeQueryOptions(viewerId))
  const hide = useHidePartnersHome(viewerId)
  // an optional section most people don't get: nothing while it loads, or the groups below
  // would jump up when it turns out hidden (review #479)
  if (query.isPending) return null
  // an extra section: an error must not take the rest of the page down
  if (!query.data?.isShown) return null
  return (
    <HomeSection
      heading={{ before: "Parťáci ", keyword: "v okolí" }}
      description="Lidi z okolí, které baví to co tebe."
      more={{ label: "Zobrazit všechny", link: { to: ROUTES.partners } }}
      footer={
        <Button
          type="button"
          variant="ghost"
          // the text on the content edge, as „Zobrazit všechny“ (#529); the ghost padding stays the target
          className="-ml-4 min-h-10 self-start"
          disabled={hide.isPending}
          onClick={() =>
            hide.mutate(undefined, {
              onSuccess: () => toast.success(PARTNERS_HIDDEN_TOAST),
              onError: () => toast.error("Parťáky se nepodařilo skrýt. Zkus to znovu."),
            })
          }
        >
          Skrýt parťáky
        </Button>
      }
    >
      <ul
        aria-label="Parťáci v okolí"
        // N8: from md three side by side — the same rows, no empty right half on desktop
        // `grid-cols-1` lets a long line be cut off; an implicit column would grow with it and
        // make the whole page scroll sideways on a phone
        className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6"
      >
        {query.data.items.map((partner) => (
          <li key={partner.id}>
            <PersonRow
              name={partner.nickname}
              photoKey={partner.photoKey}
              userId={partner.id}
              description={partnerRowLine(partner)}
            />
          </li>
        ))}
      </ul>
    </HomeSection>
  )
}
