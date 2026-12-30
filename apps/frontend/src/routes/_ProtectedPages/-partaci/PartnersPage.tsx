import { useId, useState, type ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { PageBand } from "@/components/PageBand/PageBand"
import { PersonRow } from "@/components/PersonRow/PersonRow"
import { Seo } from "@/components/Seo"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { PAGE_WITH_NAV } from "@/lib/pageLayout"
import { cn } from "@/lib/utils"

import {
  PARTNER_RADII,
  type Partner,
  type PartnerRadius,
} from "@/features/partners/api/partnersSchemas"
import { PartnerDeck } from "@/features/partners/components/PartnerDeck/PartnerDeck"
import { sharedInterestsLabel } from "@/features/partners/lib/partnerDeck"

/**
 * /partaci, Najdi parťáka (#84): the band, the okolí, and on desktop a narrow column on the
 * left with what this visit brought — the new matches — and how it works, the deck in the
 * middle of the rest, as Tinder's web app has it, so no half of the screen stays empty
 * (DESIGN.md › Layout). On a phone only the deck, centred, its buttons above the bottom
 * navigation. The page centres the deck; the deck doesn't place itself.
 */
export function PartnersPage({
  viewerId,
  viewerName,
  radiusKm,
  onRadiusChange,
  onFriendsChanged,
  onVisibilityChanged,
  plusUpsell,
  onPlusOffer,
}: {
  viewerId: string
  viewerName: string
  radiusKm: PartnerRadius
  onRadiusChange: (radius: PartnerRadius) => void
  onFriendsChanged?: () => Promise<unknown>
  onVisibilityChanged?: () => Promise<unknown>
  /** At today's limit on Free: the HobbyHub Plus dialog's trigger, from the route (PO 7. 12.). */
  plusUpsell?: ReactNode
  /** „Přidat“ over that limit opens the same dialog. */
  onPlusOffer?: (opener: HTMLElement) => void
}) {
  const [matches, setMatches] = useState<Partner[]>([])
  const radiusLabelId = useId()
  const matchesHeadingId = useId()
  return (
    <>
      <Seo title="Najdi parťáka" />
      <PageBand
        // in the navigation, so a top-level page without a way back
        variant="section"
        // no highlighted keyword: its dark text is for light sections, on the band it vanishes
        title="Najdi parťáka"
        description="Lidi z okolí, které baví to co tebe."
      />
      <div className={cn(PAGE_WITH_NAV, "gap-6")}>
        <div className="flex flex-wrap items-center gap-3">
          <p
            id={radiusLabelId}
            className="text-sm font-semibold"
          >
            Okolí
          </p>
          <ToggleGroup
            type="single"
            aria-labelledby={radiusLabelId}
            value={String(radiusKm)}
            // a single group can be emptied by a second click; the radius stays then
            onValueChange={(next) => {
              const radius = PARTNER_RADII.find((option) => String(option) === next)
              if (radius) onRadiusChange(radius)
            }}
            spacing={2}
            className="flex-wrap"
          >
            {PARTNER_RADII.map((option) => (
              <ToggleGroupItem
                key={option}
                value={String(option)}
                variant="outline"
                // the okolí chips of /akce, dark when picked
                className="h-9 rounded-full px-4 data-[state=on]:border-foreground data-[state=on]:bg-foreground data-[state=on]:font-semibold data-[state=on]:text-background"
              >
                +{option} km
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="grid gap-12 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
          {/* on a phone under the deck, never hidden: without it nobody there learns what „Přidat“
              does or sees a match (QA-A053) */}
          <aside className="flex flex-col gap-8 max-md:order-last">
            <section
              aria-labelledby={matchesHeadingId}
              className="flex flex-col gap-3"
            >
              <h2
                id={matchesHeadingId}
                className="type-card-heading"
              >
                Nové shody
              </h2>
              {matches.length ? (
                <ul className="flex flex-col gap-3">
                  {matches.map((partner) => (
                    <li key={partner.id}>
                      <PersonRow
                        name={partner.nickname}
                        userId={partner.id}
                        description={sharedInterestsLabel(partner.sharedInterests.length)}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Když tě někdo přidá taky, je to shoda a jste rovnou přátelé.
                </p>
              )}
            </section>
            <section className="flex flex-col gap-2">
              <h2 className="type-card-heading">Jak to funguje</h2>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
                <li>„Přidat“ pošle žádost o přátelství. Uvidí ji jen člověk, kterého přidáš.</li>
                <li>„Teď ne“ je tiché a nikdo se o něm nedozví. Poslední můžeš vrátit.</li>
                <li>Vzdálenost je jen přibližná, mezi středy vašich domovských míst.</li>
              </ul>
              <p className="text-sm text-muted-foreground">
                Nechceš se ukazovat ostatním? Vypni to v{" "}
                <Link
                  to={ROUTES.editProfile}
                  className="underline underline-offset-4"
                >
                  úpravě profilu
                </Link>
                .
              </p>
            </section>
          </aside>
          {/* the deck in the middle of what's left, as Tinder's web app: the column of matches on
              the left, never a card glued to the left edge with an empty half beside it */}
          <div className="flex justify-center">
            <PartnerDeck
              // a new radius is a new deck: what this one did with its cards doesn't carry over
              key={radiusKm}
              viewerId={viewerId}
              viewerName={viewerName}
              radiusKm={radiusKm}
              onWiden={onRadiusChange}
              onFriendsChanged={onFriendsChanged}
              onVisibilityChanged={onVisibilityChanged}
              onMatch={(partner) => setMatches((previous) => [partner, ...previous])}
              plusUpsell={plusUpsell}
              onPlusOffer={onPlusOffer}
            />
          </div>
        </div>
      </div>
    </>
  )
}
