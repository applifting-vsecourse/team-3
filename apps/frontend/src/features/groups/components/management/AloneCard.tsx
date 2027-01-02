import type { GroupType } from "@/features/groups/api/groupSchemas"
import { groupEmptySteps } from "@/features/groups/lib/groupEmptySteps"

/** In place of the requests while the admin is alone: how people get here. */
export function AloneCard({ type }: { type: GroupType }) {
  return (
    <section
      aria-labelledby="group-alone"
      className="flex flex-col gap-3 rounded-2xl border border-card-border bg-card p-5 text-card-foreground"
    >
      <h2
        id="group-alone"
        className="type-card-heading"
      >
        Ve skupině jsi zatím jen ty
      </h2>
      <ol className="flex list-inside list-decimal flex-col gap-3">
        {groupEmptySteps(type).map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </section>
  )
}
