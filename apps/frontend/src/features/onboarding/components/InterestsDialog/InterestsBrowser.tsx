import { useLayoutEffect, useRef, useState, type RefObject } from "react"
import { ArrowLeft } from "lucide-react"

import { Button } from "@/components/ui/button"
import { searchActivities } from "@/lib/catalog/activitySelection"
import type { Activity, ActivityCategory } from "@/lib/catalog/catalogSchemas"

import { ActivityCards } from "./ActivityCards"
import { CategoryCards } from "./CategoryCards"
import { InterestsSearch } from "./InterestsSearch"
import { PickedChips } from "./PickedChips"

export type InterestsBrowserProps = {
  categories: ActivityCategory[]
  picked: { id: string; name: string }[]
  /** As many as the API takes. */
  limit: number
  isDisabled: boolean
  onToggle: (activity: Activity) => void
  onRemove: (id: string) => void
  searchRef: RefObject<HTMLInputElement | null>
  searchLabel: string
}

function useInterestsNavigation() {
  const [query, setQuery] = useState("")
  const [categoryId, setCategoryId] = useState<string>()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isStepChanged = useRef(false)
  const search = query.trim()

  // the card or the button pressed is gone with the step: the focus goes to the new one's heading
  useLayoutEffect(() => {
    if (!isStepChanged.current) return
    isStepChanged.current = false
    headingRef.current?.focus()
  })

  // typed while scrolled down: the results start above, so they come to the eye, not the focus
  useLayoutEffect(() => {
    if (search) headingRef.current?.scrollIntoView({ block: "start" })
  }, [search])

  const show = (id: string | undefined) => {
    isStepChanged.current = true
    setQuery("")
    setCategoryId(id)
  }

  return { query, setQuery, search, categoryId, show, headingRef }
}

/**
 * What „Upravit zájmy“ shows: the search, what is picked and under it a category first, then its
 * activities. A search goes through all the categories and, once cleared, leaves the category
 * open under it. The search stays in place, the rest scrolls.
 */
export function InterestsBrowser(props: InterestsBrowserProps) {
  const { categories, picked, limit, isDisabled } = props
  const { query, setQuery, search, categoryId, show, headingRef } = useInterestsNavigation()
  const category = categories.find(({ id }) => id === categoryId)
  const found = search ? searchActivities(categories, search) : []
  const hasFoundNothing = search !== "" && found.length === 0
  const pickedIds = picked.map(({ id }) => id)

  const heading = hasFoundNothing
    ? "Tohle hledání nic nenašlo"
    : search
      ? `Výsledky pro „${search}“`
      : (category?.name ?? "Vyber okruh")
  const choices = search ? found : category?.activities.map((activity) => ({ activity, category }))
  const allCategories = (
    <Button
      type="button"
      variant="ghost"
      className="min-h-11"
      onClick={() => show(undefined)}
    >
      <ArrowLeft aria-hidden /> Všechny okruhy
    </Button>
  )

  return (
    <>
      <InterestsSearch
        label={props.searchLabel}
        value={query}
        onChange={setQuery}
        inputRef={props.searchRef}
      />
      {/* always here, so a screen reader hears it change; the heading alone would stay silent */}
      <p
        aria-live="polite"
        className="sr-only"
      >
        {search ? `Nalezené aktivity: ${found.length}` : null}
      </p>
      {/* room for the focus rings, which the scrolling would cut off */}
      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-1">
        <PickedChips
          picked={picked}
          limit={limit}
          isDisabled={isDisabled}
          onRemove={props.onRemove}
        />
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h3
              ref={headingRef}
              tabIndex={-1}
              className="min-w-0 text-sm font-semibold wrap-break-word outline-none"
            >
              {heading}
            </h3>
            {category && !search ? allCategories : null}
          </div>
          {hasFoundNothing ? (
            <div className="flex flex-col items-start gap-1">
              <p className="text-sm text-muted-foreground">
                Zkus jiný název, nebo se vrať na všechny okruhy.
              </p>
              <div className="-ml-4">{allCategories}</div>
            </div>
          ) : choices ? (
            <ActivityCards
              choices={choices}
              pickedIds={pickedIds}
              isDisabled={isDisabled}
              isFull={picked.length >= limit}
              onToggle={props.onToggle}
            />
          ) : (
            <CategoryCards
              categories={categories}
              pickedIds={pickedIds}
              onOpen={show}
            />
          )}
        </section>
      </div>
    </>
  )
}
