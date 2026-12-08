import { Link } from "@tanstack/react-router"

import { ROUTES } from "@/app/routes"
import { Button } from "@/components/ui/button"
import { selectionLabel } from "@/lib/catalog/activitySelection"
import { toActivitySelection, type Catalog } from "@/lib/catalog/catalogSearch"
import { ALL_LOCALITIES_SLUG, localityName } from "@/lib/catalog/localityOptions"
import { cn } from "@/lib/utils"

import { GroupCard } from "@/features/groups/components/GroupCard"
import { GROUP_GRID } from "@/features/groups/components/GroupList"
import { groupFacts } from "@/features/groups/lib/formatGroup"
import type { GroupsSearch } from "@/features/groups/lib/groupsSearch"
import type { NearGroup } from "@/features/groups/lib/nearestGroups"
import { newGroupSearchFrom } from "@/features/groups/lib/newGroupSearch"

type EmptyGroupsProps = {
  search: GroupsSearch
  catalog: Catalog | undefined
  /** A visitor founds a group after signing up, so „Založit skupinu“ goes there first. */
  isVisitor: boolean
  /** Changes some of the URL's filters, like the filter bar. */
  onSearchChange: (patch: Partial<GroupsSearch>) => void
  /** The nearest groups with the same other filters (`nearestGroups`, #469); the page loads them. */
  nearest?: NearGroup[]
  /**
   * How many groups the whole country has with the same other filters, undefined until known:
   * „Hledat v celém Česku“ only when it finds some (QA-A154).
   */
  countryCount?: number
  /** The whole country's count failed to load: the way there stays, groups may be there (review #735). */
  hasCountryCountFailed?: boolean
}

/**
 * /skupiny without results (Figma A-07e, A-07ed; UX audit U3): what found nothing, then
 * the ways on — the whole country, without the activity, and founding the group nobody has
 * yet, with the activity and the locality already filled in. As /akce (EmptyEvents, #170).
 *
 * Figma's „V Novém Boru zatím žádná skupina na komunitní zahradu není.“ needs the locality
 * in the locative and the activity in the accusative, which the catalog doesn't have; the
 * filters are named as their chips name them instead.
 */
export function EmptyGroups({
  search,
  catalog,
  isVisitor,
  onSearchChange,
  nearest = [],
  countryCount,
  hasCountryCountFailed = false,
}: EmptyGroupsProps) {
  const isEverywhere = search.lokalita === ALL_LOCALITIES_SLUG
  const hasActivity = search.kategorie !== undefined || search.aktivita !== undefined
  const isUpcomingOnly = search.akce !== undefined
  const canWidenToCountry =
    !isEverywhere && (countryCount === undefined ? hasCountryCountFailed : countryCount > 0)
  const isLocalityOnly = search.q === undefined && !hasActivity && !isUpcomingOnly
  const canWiden = canWidenToCountry || !isLocalityOnly
  const filters = catalog
    ? [
        // the searched text is a filter too, and the narrowest one, as on /akce (QA-12, #535)
        search.q !== undefined && `„${search.q}“`,
        localityName(search.lokalita ?? ALL_LOCALITIES_SLUG, catalog.localities),
        selectionLabel(toActivitySelection(search), catalog.categories),
        isUpcomingOnly && "Jen s nadcházející akcí",
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined
  // the card names the group's locality; its line says how far from the chosen one (#469)
  const filtersLocality = catalog
    ? localityName(search.lokalita ?? ALL_LOCALITIES_SLUG, catalog.localities)
    : ""
  const prefill = newGroupSearchFrom(search)
  const prefillQuery = new URLSearchParams(prefill).toString()

  return (
    <div className="flex flex-col items-start gap-3 py-6">
      {/* the locality alone isn't a filter: one sentence, as /akce says it (DESIGN.md, QA-A017) */}
      {isLocalityOnly ? (
        <p className="text-body">
          {isEverywhere
            ? "Zatím tu žádná skupina není."
            : `V lokalitě ${filtersLocality} zatím žádná skupina není.`}
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          <p className="text-body">Žádná skupina zatím neodpovídá filtrům:</p>
          {filters ? <p className="text-sm font-semibold">{filters}</p> : null}
        </div>
      )}
      {nearest.length > 0 ? (
        <section
          aria-labelledby="nearest-groups"
          className="flex w-full flex-col gap-3 pt-2"
        >
          <h2
            id="nearest-groups"
            className="type-feature"
          >
            Nejbližší skupiny
          </h2>
          <ul className={cn(GROUP_GRID, "w-full")}>
            {nearest.map(({ group, distanceKm }) => (
              <li key={group.id}>
                {/* the distance on the card's own line, first, so a phone doesn't cut it off
                    and it can't be read as the next card's (#529) */}
                <GroupCard
                  group={group}
                  facts={`${distanceKm.toLocaleString("cs", { maximumFractionDigits: distanceKm < 10 ? 1 : 0 })} km od lokality ${filtersLocality} · ${groupFacts(group)}`}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {/* the ways on under each other, as Figma A-07e draws them */}
      {/* the searched text first: it is what the visitor typed last (QA-12, #535) */}
      {search.q !== undefined ? (
        <Button
          variant="outline"
          size="lg"
          onClick={() => onSearchChange({ q: undefined })}
        >
          Zrušit hledání
        </Button>
      ) : null}
      {canWidenToCountry ? (
        <Button
          variant="outline"
          size="lg"
          onClick={() => onSearchChange({ lokalita: ALL_LOCALITIES_SLUG })}
        >
          Hledat v celém Česku
        </Button>
      ) : null}
      {hasActivity ? (
        <Button
          variant="outline"
          size="lg"
          onClick={() => onSearchChange({ kategorie: undefined, aktivita: undefined })}
        >
          Zrušit typ aktivity
        </Button>
      ) : null}
      {isUpcomingOnly ? (
        <Button
          variant="outline"
          size="lg"
          onClick={() => onSearchChange({ akce: undefined })}
        >
          Ukázat i skupiny bez akce
        </Button>
      ) : null}
      {/* a button like the ones above (#469: ghost read as plain text, off their edge); the
          main one when there is nothing to widen, as „Založit akci“ in EmptyEvents */}
      <Button
        asChild
        variant={canWiden ? "outline" : "default"}
        size="lg"
      >
        {isVisitor ? (
          // the router encodes `from` once; the way back keeps the prefill
          <Link
            to={ROUTES.signup}
            search={{
              from: prefillQuery ? `/skupiny/nova?${prefillQuery}` : "/skupiny/nova",
            }}
          >
            Založit skupinu
          </Link>
        ) : (
          <Link
            to="/skupiny/nova"
            search={prefill}
          >
            Založit skupinu
          </Link>
        )}
      </Button>
    </div>
  )
}
