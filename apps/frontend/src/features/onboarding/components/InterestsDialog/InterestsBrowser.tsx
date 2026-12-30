import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react"
import { ArrowLeft, Search } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { searchActivities } from "@/lib/catalog/activitySelection"
import type { Activity, ActivityCategory } from "@/lib/catalog/catalogSchemas"

import { ActivityCards } from "./ActivityCards"
import { CategoryCards } from "./CategoryCards"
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

/**
 * What „Upravit zájmy“ shows: the search, what is picked and under it a category first, then its
 * activities. A search goes through all the categories and, once cleared, leaves the category
 * open under it. The search stays in place, the rest scrolls.
 */
export function InterestsBrowser({
  categories,
  picked,
  limit,
  isDisabled,
  onToggle,
  onRemove,
  searchRef,
  searchLabel,
}: InterestsBrowserProps) {
  const searchId = useId()
  const [query, setQuery] = useState("")
  const [categoryId, setCategoryId] = useState<string>()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isStepChanged = useRef(false)
  const search = query.trim()
  const category = categories.find(({ id }) => id === categoryId)
  const found = search ? searchActivities(categories, search) : []
  const hasFoundNothing = search !== "" && found.length === 0
  const pickedIds = picked.map(({ id }) => id)

  // the card or the button pressed is gone with the step: the focus goes to the new one's heading
  useLayoutEffect(() => {
    if (!isStepChanged.current) return
    isStepChanged.current = false
    headingRef.current?.focus()
  })

  const show = (id: string | undefined) => {
    isStepChanged.current = true
    setQuery("")
    setCategoryId(id)
  }

  const heading = hasFoundNothing
    ? "Tohle hledání nic nenašlo"
    : search
      ? `Výsledky pro „${search}“`
      : (category?.name ?? "Vyber okruh")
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
  const cards = {
    pickedIds,
    isDisabled,
    isFull: picked.length >= limit,
    onToggle,
  }

  return (
    <>
      <div className="flex shrink-0 flex-col gap-1.5">
        <Label
          htmlFor={searchId}
          className="text-caption font-medium"
        >
          {searchLabel}
        </Label>
        <div className="relative">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id={searchId}
            ref={searchRef}
            type="search"
            placeholder="např. volejbal"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-11 bg-card pl-10"
          />
        </div>
      </div>
      {/* room for the focus rings, which the scrolling would cut off */}
      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-1">
        <PickedChips
          picked={picked}
          limit={limit}
          isDisabled={isDisabled}
          onRemove={onRemove}
        />
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h3
              ref={headingRef}
              tabIndex={-1}
              aria-live={search ? "polite" : undefined}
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
          ) : search ? (
            <ActivityCards
              {...cards}
              choices={found}
            />
          ) : category ? (
            <ActivityCards
              {...cards}
              choices={category.activities.map((activity) => ({ activity, category }))}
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
