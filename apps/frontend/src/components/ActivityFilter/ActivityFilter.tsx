import { useRef, useState } from "react"

import { FilterChip } from "@/components/FilterChip/FilterChip"
import { FilterPanel } from "@/components/FilterPanel/FilterPanel"
import { DESKTOP_QUERY, useMediaQuery } from "@/hooks/useMediaQuery"
import {
  categoryState,
  searchActivities,
  selectionLabel,
  toggleActivity,
  toggleCategory,
  type ActivitySelection,
} from "@/lib/catalog/activitySelection"
import type { ActivityCategory } from "@/lib/catalog/catalogSchemas"
import { cn } from "@/lib/utils"

import { ActivitySearchField } from "./ActivitySearchField"
import { ActivitySearchResults } from "./ActivitySearchResults"
import { CategoryActivities } from "./CategoryActivities"
import { CategoryRow } from "./CategoryRow"

type ActivityFilterProps = {
  /** The applied selection. */
  selection: ActivitySelection
  categories: ActivityCategory[]
  onChange: (selection: ActivitySelection) => void
  /** Chip and panel title: „Typ aktivity“ on /akce, „Aktivita“ on /skupiny. */
  filterName?: string
  /** The apply button, e.g. „Zobrazit 12 akcí“ for the selection being edited. */
  applyLabel: string
  /** The selection being edited while the panel is open, undefined once it closes, so the page can preview its result. */
  onDraftChange?: (draft: ActivitySelection | undefined) => void
}

/**
 * Chip „Typ aktivity“ › category › activity (Figma: Popover – typ aktivity,
 * A-02a, A-02b). Counts per item need /api/events/facets, so they are hidden.
 */
export function ActivityFilter({
  selection: current,
  categories,
  onChange,
  filterName = "Typ aktivity",
  applyLabel,
  onDraftChange,
}: ActivityFilterProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState(current)
  const [query, setQuery] = useState("")
  const searchRef = useRef<HTMLInputElement>(null)
  // desktop: the category shown on the right; mobile: the opened second level
  const [shownSlug, setShownSlug] = useState<string | undefined>()

  const shown = categories.find((c) => c.slug === shownSlug)
  const isSecondLevel = !isDesktop && shown !== undefined && !query
  const label = selectionLabel(current, categories, filterName)
  const results = query.trim() ? searchActivities(categories, query) : undefined
  const isNotFound = results?.length === 0

  const updateDraft = (selection: ActivitySelection) => {
    setDraft(selection)
    onDraftChange?.(selection)
  }
  const close = () => {
    setIsOpen(false)
    onDraftChange?.(undefined)
  }
  const apply = (selection: ActivitySelection) => {
    onChange(selection)
    close()
  }

  return (
    <FilterPanel
      title={isSecondLevel ? shown.name : filterName}
      onBack={isSecondLevel ? () => setShownSlug(undefined) : undefined}
      backLabel="Zpět na kategorie"
      isOpen={isOpen}
      onOpenChange={(isOpening) => {
        if (!isOpening) return close()
        updateDraft(current)
        setQuery("")
        // desktop opens on the first category with something selected
        setShownSlug(
          isDesktop
            ? (categories.find((c) => categoryState(current, c) !== "off") ?? categories[0])?.slug
            : undefined,
        )
        setIsOpen(true)
      }}
      trigger={
        <FilterChip
          isSelected={Boolean(label)}
          filterName={filterName}
        >
          {label ?? filterName}
        </FilterChip>
      }
      resetLabel="Zrušit výběr"
      onReset={() => apply({ categories: [], activities: [] })}
      applyLabel={applyLabel}
      onApply={() => apply(draft)}
      popoverClassName="w-auto"
      initialFocusRef={searchRef}
    >
      {isSecondLevel ? null : (
        <ActivitySearchField
          value={query}
          onChange={setQuery}
          // Enter ticks (or unticks) the best match, as in the locality's search (#167)
          onEnter={() => {
            const best = results?.[0]
            if (best) updateDraft(toggleActivity(draft, best.category, best.activity))
          }}
          inputRef={searchRef}
        />
      )}

      {/* in the DOM from the start, empty, so a screen reader announces the text put in it */}
      <p
        role="status"
        className={cn(isNotFound && "mt-2 px-4 py-3 text-sm text-muted-foreground md:w-80")}
      >
        {isNotFound ? "Takovou aktivitu v katalogu nemáme. Vyber, kam nejvíc patří:" : null}
      </p>

      {results ? (
        <ActivitySearchResults
          categories={categories}
          results={results}
          selection={draft}
          onChange={updateDraft}
        />
      ) : isDesktop ? (
        <div className="mt-2 flex">
          <ul className="flex w-80 flex-col">
            {categories.map((category) => (
              <li key={category.id}>
                <CategoryRow
                  category={category}
                  state={categoryState(draft, category)}
                  isHighlighted={category.slug === shownSlug}
                  onToggle={() => updateDraft(toggleCategory(draft, category))}
                  onOpen={() => setShownSlug(category.slug)}
                />
              </li>
            ))}
          </ul>
          <div
            aria-hidden
            className="mx-2 w-px self-stretch bg-border"
          />
          {shown ? (
            <CategoryActivities
              category={shown}
              selection={draft}
              onChange={updateDraft}
              className="w-80"
            />
          ) : null}
        </div>
      ) : shown ? (
        <CategoryActivities
          category={shown}
          selection={draft}
          onChange={updateDraft}
        />
      ) : (
        <ul className="mt-2 flex flex-col">
          {categories.map((category) => (
            <li key={category.id}>
              <CategoryRow
                category={category}
                state={categoryState(draft, category)}
                onToggle={() => updateDraft(toggleCategory(draft, category))}
                onOpen={() => setShownSlug(category.slug)}
              />
            </li>
          ))}
        </ul>
      )}
    </FilterPanel>
  )
}
