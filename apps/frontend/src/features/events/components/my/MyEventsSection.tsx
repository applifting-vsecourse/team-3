import { useId, type ReactNode } from "react"

import { MY_EVENTS_GRID } from "./myEventsGrid"

/** A section of cards under its heading, Figma Display/Feature („Potvrzené (5)“, C-01, C-01d). */
export function MyEventsSection({
  title,
  note,
  children,
}: {
  title: string
  /** One line under the heading, e.g. why Z mých skupin is here. */
  note?: string
  children: ReactNode
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 md:gap-4"
    >
      <h2
        id={headingId}
        className="type-feature"
      >
        {title}
      </h2>
      {note ? <p className="-mt-1 text-sm text-muted-foreground md:-mt-2">{note}</p> : null}
      <ul className={MY_EVENTS_GRID}>{children}</ul>
    </section>
  )
}
