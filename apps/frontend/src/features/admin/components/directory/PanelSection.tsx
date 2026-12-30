import { type ReactNode } from "react"

/** A section of a panel: a heading and what follows, separated by space, not lines. */
export function PanelSection({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 pt-2">
      <h3 className="type-card-heading">{title}</h3>
      {children}
    </section>
  )
}
