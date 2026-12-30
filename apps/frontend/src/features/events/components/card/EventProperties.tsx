import type { LucideIcon } from "lucide-react"

export type EventProperty = { label: string; icon: LucideIcon }

/** One quiet line of what the event is like: „Jen pro členy“, „Topováno“ (DESIGN.md › Card tags). */
export function EventProperties({ properties }: { properties: EventProperty[] }) {
  // not a list: it would add items to the list of cards around it
  return (
    <p
      data-slot="event-properties"
      className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted-foreground"
    >
      {properties.map(({ label, icon: Icon }, index) => (
        <span
          key={label}
          className="flex items-center gap-1"
        >
          <Icon
            aria-hidden
            className="size-3.5 shrink-0"
          />
          {index > 0 ? <span className="sr-only">, </span> : null}
          {label}
        </span>
      ))}
    </p>
  )
}
