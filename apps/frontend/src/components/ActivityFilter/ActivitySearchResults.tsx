import {
  isOtherActivity,
  type ActivityMatch,
  type ActivitySelection,
} from "@/lib/catalog/activitySelection"
import type { ActivityCategory } from "@/lib/catalog/catalogSchemas"

import { ActivityRows } from "./ActivityRows"

/** What „Hledat aktivitu“ found; with nothing, the „Jiné…“ under the status saying so. */
export function ActivitySearchResults({
  categories,
  results,
  selection,
  onChange,
}: {
  categories: ActivityCategory[]
  results: ActivityMatch[]
  selection: ActivitySelection
  onChange: (selection: ActivitySelection) => void
}) {
  if (results.length === 0) {
    // not a dead end: the form offers the same (ActivityCombobox)
    const others = categories.flatMap((category) =>
      category.activities
        .filter((activity) => isOtherActivity(activity.name))
        .map((activity) => ({ category, activity })),
    )
    return (
      <ActivityRows
        rows={others}
        selection={selection}
        onChange={onChange}
        label="Jiné aktivity"
        className="md:w-80"
      />
    )
  }
  return (
    <ActivityRows
      rows={results}
      selection={selection}
      onChange={onChange}
      label="Nalezené aktivity"
      className="mt-2 md:w-80"
    />
  )
}
